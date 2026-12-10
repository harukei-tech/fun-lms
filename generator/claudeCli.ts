/**
 * Claude Code CLI（claude -p）で AI を呼ぶ。API キーではなく、Claude のサブスクリプションのトークン
 * （claude setup-token で作る CLAUDE_CODE_OAUTH_TOKEN）で動く。
 *
 * サブスクリプションは本人が使うためのもの。この生成サービスは本人の PC の 127.0.0.1 にだけ公開し、
 * 本人のブラウザ（許可したオリジンの画面）からだけ呼べるようにしている（generator/service.ts）。
 */
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { GEN_OUTPUT_JSON_SCHEMA, GenerateError, MODEL, type Model } from "./generate";

/** node_modules に入っている Claude Code（devDependencies の @anthropic-ai/claude-code） */
const DEFAULT_BIN = fileURLToPath(new URL("../node_modules/.bin/claude", import.meta.url));
const TIMEOUT_MS = 10 * 60 * 1000;

export interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
}
export type Runner = (args: string[], stdin: string) => Promise<RunResult>;

export const spawnRunner =
  (bin = DEFAULT_BIN): Runner =>
  (args, stdin) =>
    new Promise((resolve, reject) => {
      // CLAUDE.md などを拾わないよう、空の作業ディレクトリで動かす
      const child = spawn(bin, args, { cwd: tmpdir(), env: process.env, stdio: ["pipe", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => child.kill("SIGTERM"), TIMEOUT_MS);
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      child.on("error", (e) => {
        clearTimeout(timer);
        reject(e);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        resolve({ code, stdout, stderr });
      });
      child.stdin.end(stdin);
    });

export function cliArgs(system: string): string[] {
  return [
    "-p",
    "--output-format", "json",
    "--json-schema", JSON.stringify(GEN_OUTPUT_JSON_SCHEMA),
    "--system-prompt", system,
    // 問題を作るだけなので、ファイル操作やコマンドなどのツールは一切使わせない
    "--tools", "",
    "--strict-mcp-config",
    "--model", MODEL,
    // 正しさが大事なので high（Opus 5.5 の既定は medium）
    "--effort", "high",
    "--no-session-persistence",
  ];
}

interface CliResult {
  type?: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
  structured_output?: unknown;
}

/** claude -p --output-format json の結果から、AI の出力（JSON）を取り出す */
export function readCliOutput(run: RunResult): unknown {
  let data: CliResult;
  try {
    data = JSON.parse(run.stdout) as CliResult;
  } catch {
    const msg = `${run.stdout}\n${run.stderr}`;
    if (/login|auth|token|credential|401/i.test(msg)) {
      throw new GenerateError("Claude Code にログインできませんでした。.env の CLAUDE_CODE_OAUTH_TOKEN を確認してください。", 503);
    }
    console.error("claude の出力を読めませんでした", run.code, run.stderr.slice(0, 2000));
    throw new GenerateError("AIを呼び出せませんでした。生成サービスのログを確認してください。", 502);
  }
  if (data.is_error || (data.subtype && data.subtype !== "success")) {
    const msg = data.result ?? data.subtype ?? "";
    console.error("claude がエラーを返しました", data.subtype, msg.slice(0, 2000));
    if (/login|auth|token|credential|401/i.test(msg)) {
      throw new GenerateError("Claude Code にログインできませんでした。.env の CLAUDE_CODE_OAUTH_TOKEN を確認してください。", 503);
    }
    if (/limit|usage|429|overloaded|rate/i.test(msg)) {
      throw new GenerateError("いまは使える量の上限に達しているか、混み合っています。時間をおいて試してください。", 429);
    }
    throw new GenerateError("AIの呼び出しに失敗しました。もう一度試してください。", 502);
  }
  if (data.structured_output !== undefined) return data.structured_output;
  // 念のため：構造化出力が無ければ、本文を JSON として読む
  try {
    return JSON.parse(data.result ?? "");
  } catch {
    throw new GenerateError("AIの出力を読み取れませんでした。もう一度試してください。", 502);
  }
}

export function claudeCliModel(run: Runner = spawnRunner()): Model {
  return async ({ system, prompt }) => readCliOutput(await run(cliArgs(system), prompt));
}
