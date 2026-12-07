/** Public information page, served at "/" on the same host as the connector. */

const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export const INFO_PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
};

export function infoPage(opts: { origin: string; version: string; tokenRequired: boolean }) {
  const connector = escape(new URL("/mcp", opts.origin).href);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>WFI workflows connector (pilot)</title>
<style>
  :root { color-scheme: light dark; --fg:#1d1d1b; --bg:#fbfaf7; --muted:#5f5b53; --line:#d9d4c7; --warn-bg:#fff4d6; --warn-fg:#5a4200; }
  @media (prefers-color-scheme: dark) { :root { --fg:#ecebe6; --bg:#1b1b19; --muted:#aaa69c; --line:#3a3833; --warn-bg:#3a3010; --warn-fg:#f3dc9b; } }
  body { margin:0; background:var(--bg); color:var(--fg); font:16px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width:44rem; margin:0 auto; padding:2.5rem 1rem 3rem; }
  h1 { font-size:1.6rem; line-height:1.25; margin:0 0 .25rem; }
  .tag { display:inline-block; font-size:.8rem; letter-spacing:.04em; text-transform:uppercase; border:1px solid var(--line); border-radius:999px; padding:.1rem .6rem; color:var(--muted); }
  .notice { background:var(--warn-bg); color:var(--warn-fg); border-radius:.5rem; padding:.9rem 1rem; margin:1.25rem 0; }
  code { font:0.95em ui-monospace, SFMono-Regular, Menlo, monospace; overflow-wrap:anywhere; }
  h2 { font-size:1.1rem; margin:2rem 0 .5rem; }
  ul { padding-left:1.2rem; } li { margin:.25rem 0; }
  footer { margin-top:2.5rem; color:var(--muted); font-size:.9rem; border-top:1px solid var(--line); padding-top:1rem; }
</style>
</head>
<body>
<main>
<span class="tag">Pilot</span>
<h1>WFI workflows connector</h1>
<p>A Model Context Protocol connector that gives AI assistants WFI's published workflow instructions and the public WFI Scientific Canon.</p>
<div class="notice"><strong>Pilot: use fictional data only.</strong> Do not enter real study data, paper text, unpublished results or personal data. Outputs are not scientific approval by WFI.</div>
<h2>Connecting</h2>
<ul>
  <li>Connector URL: <code>${connector}</code></li>
  <li>${opts.tokenRequired
    ? "Access needs the connector token held by WFI organisation owners, who add the connector for their organisation."
    : "No sign-in is needed: the workflow instructions and Canon references served here are public."}</li>
  <li>Workflow files are checked against committed release pins. Assistants are instructed to verify the published file hashes before running helpers; native compliance needs separate testing.</li>
</ul>
<h2>What is recorded</h2>
<ul>
  <li>For each request: the time and the tool name. No prompts, paper text, arguments or other content.</li>
  <li>The hosting provider also records standard request metadata (time, path, IP address, browser type).</li>
</ul>
<footer>Version ${escape(opts.version)} · Welfare Footprint Institute · Pilot</footer>
</main>
</body>
</html>`;
}
