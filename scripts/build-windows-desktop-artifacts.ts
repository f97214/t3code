#!/usr/bin/env node
// @effect-diagnostics nodeBuiltinImport:off globalConsole:off - Sequential child runs that stream their output.

// Builds the x64 Windows installer and this fork's portable zip from one bundle build.
// Extra arguments (--build-version, --verbose, ...) go to both packaging runs.

import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { ancestorNodeModulesPaths } from "./build-desktop-artifact.ts";

const repoRoot = NodeURL.fileURLToPath(new URL("..", import.meta.url));
const forwardedArgs = process.argv.slice(2);
const keepStage =
  forwardedArgs.includes("--keep-stage") ||
  /^(1|true|yes|y|on)$/i.test(process.env.T3CODE_DESKTOP_KEEP_STAGE ?? "");

// The packaged-bundle probe refuses to pass when a node_modules is visible above its temp
// directory, and %TEMP% sits under the user profile, which may hold one. Use a sibling of the
// checkout instead, checked here so a bad location fails before the long build.
const buildTempRoot = NodePath.resolve(repoRoot, "..", "t3code-build-tmp");
const visibleNodeModules = ancestorNodeModulesPaths(
  NodePath.join(buildTempRoot, "run"),
  NodePath.sep,
).filter((candidate) => NodeFS.existsSync(candidate));
if (visibleNodeModules.length > 0) {
  console.error(
    `${visibleNodeModules.join(", ")} is visible from ${buildTempRoot}, so the packaged-bundle probe would fail. Move the checkout or that folder.`,
  );
  process.exit(1);
}
NodeFS.mkdirSync(buildTempRoot, { recursive: true });
const buildTemp = NodeFS.mkdtempSync(NodePath.join(buildTempRoot, "run-"));

const baseEnv = { ...process.env, TEMP: buildTemp, TMP: buildTemp };
const packageEnv = {
  ...baseEnv,
  // The preflight also demands MSVC Spectre libraries, which only a node-pty source build links,
  // and node-pty ships win32 prebuilds. Reusing the resource monitor built below skips it.
  T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR: "true",
  // Endpoint protection can still lock the probed exe when the build removes its stage, failing
  // a finished build. Keep the stage and remove it below with retries instead.
  T3CODE_DESKTOP_KEEP_STAGE: "true",
};
const buildArgs = ["scripts/build-desktop-artifact.ts", "--platform", "win", "--arch", "x64"];

// Rust links with the newest Visual Studio install even when its MSVC toolset lacks the x64
// libraries, failing with LNK1181. Use the vcvars64 of the newest install that has them.
const findVcvars64 = (): string | undefined => {
  const vswhere = NodePath.join(
    process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)",
    "Microsoft Visual Studio",
    "Installer",
    "vswhere.exe",
  );
  const listed = NodeChildProcess.spawnSync(
    vswhere,
    ["-all", "-prerelease", "-products", "*", "-sort", "-utf8", "-property", "installationPath"],
    { encoding: "utf8" },
  );
  if (listed.status !== 0) return undefined;
  for (const installPath of listed.stdout.split(/\r?\n/).map((line) => line.trim())) {
    const buildDir = NodePath.join(installPath, "VC", "Auxiliary", "Build");
    const versionFile = NodePath.join(buildDir, "Microsoft.VCToolsVersion.default.txt");
    if (installPath === "" || !NodeFS.existsSync(versionFile)) continue;
    const toolsDir = NodePath.join(
      installPath,
      "VC",
      "Tools",
      "MSVC",
      NodeFS.readFileSync(versionFile, "utf8").trim(),
    );
    const vcvars64 = NodePath.join(buildDir, "vcvars64.bat");
    if (
      NodeFS.existsSync(NodePath.join(toolsDir, "lib", "x64", "legacy_stdio_definitions.lib")) &&
      NodeFS.existsSync(vcvars64)
    ) {
      return vcvars64;
    }
  }
  return undefined;
};

const cargoArgs = [
  "build",
  "--locked",
  "--release",
  "--manifest-path",
  // Absolute because vcvars changes directory when VSCMD_START_DIR is set.
  NodePath.join(repoRoot, "native", "resource-monitor", "Cargo.toml"),
  "--target",
  "x86_64-pc-windows-msvc",
];

// Ctrl+C also reaches the children through the console. Outlive them so they can still write
// their output while cleaning up, and so the build files below are removed. A second Ctrl+C
// stops waiting.
let interrupted = false;
process.on("SIGINT", () => {
  if (interrupted) process.exit(130);
  interrupted = true;
});

const vcvars64 = findVcvars64();
if (vcvars64 !== undefined) console.log(`Building the resource monitor with ${vcvars64}.`);
const cargo =
  vcvars64 === undefined
    ? NodeChildProcess.spawnSync("cargo", cargoArgs, {
        cwd: repoRoot,
        stdio: "inherit",
        env: baseEnv,
      })
    : NodeChildProcess.spawnSync(
        "cmd.exe",
        ["/d", "/c", "call", vcvars64, "&&", "cargo", ...cargoArgs],
        { cwd: repoRoot, stdio: "inherit", env: baseEnv },
      );
if (cargo.error) {
  console.error(
    `Could not run ${vcvars64 === undefined ? "cargo" : "cmd.exe"}: ${String(cargo.error)}`,
  );
}
let status = cargo.status ?? 1;
if (status !== 0 && vcvars64 !== undefined) {
  console.error(`Building the resource monitor failed in the ${vcvars64} environment.`);
}

const PROBE_TIMEOUT_MESSAGE = "The native-load probe did not finish within";

const runPackaging = (args: ReadonlyArray<string>, env: NodeJS.ProcessEnv) =>
  new Promise<{ readonly status: number; readonly probeTimedOut: boolean }>((resolve) => {
    const child = NodeChildProcess.spawn(process.execPath, args, {
      cwd: repoRoot,
      env,
      stdio: ["inherit", "pipe", "pipe"],
    });
    const tails = { stdout: "", stderr: "" };
    for (const name of ["stdout", "stderr"] as const) {
      child[name].pipe(process[name], { end: false });
      child[name].on("data", (chunk: Buffer) => {
        tails[name] = (tails[name] + chunk.toString()).slice(-65_536);
      });
    }
    child.on("error", (error) => {
      console.error(`Could not run ${process.execPath}: ${String(error)}`);
      resolve({ status: 1, probeTimedOut: false });
    });
    child.on("close", (code) =>
      resolve({
        status: code ?? 1,
        probeTimedOut: Object.values(tails).some((tail) => tail.includes(PROBE_TIMEOUT_MESSAGE)),
      }),
    );
  });

const packageTargets: ReadonlyArray<readonly [string, NodeJS.ProcessEnv]> = [
  ["nsis", packageEnv],
  // The env var, not --skip-build, so a forwarded --skip-build does not repeat the flag.
  ["zip", { ...packageEnv, T3CODE_DESKTOP_SKIP_BUILD: "true" }],
];
for (const [target, env] of packageTargets) {
  if (status !== 0 || interrupted) break;
  const args = [...buildArgs, "--target", target, ...forwardedArgs];
  let run = await runPackaging(args, env);
  // Endpoint protection can hold a freshly packaged exe past the probe timeout; the same files
  // pass when packaged again. The probe runs after the bundle build, so the retry reuses it.
  if (run.status !== 0 && run.probeTimedOut && !interrupted) {
    console.log(`The ${target} native-load probe timed out; packaging ${target} once more.`);
    run = await runPackaging(args, { ...env, T3CODE_DESKTOP_SKIP_BUILD: "true" });
  }
  status = run.status;
}

if (keepStage) {
  console.log(`Kept the build files in ${buildTemp}.`);
} else {
  try {
    NodeFS.rmSync(buildTemp, { recursive: true, force: true, maxRetries: 10, retryDelay: 1000 });
  } catch (error) {
    console.warn(`Could not remove ${buildTemp}; delete it once nothing holds its files.`, error);
  }
}
process.exitCode = interrupted ? 130 : status;
