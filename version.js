// Shows the git commit in the corner so you can tell which version you are looking at.
// Served from a checkout (python3 -m http.server) it reads .git directly, so it is the exact commit
// checked out. On GitHub Pages there is no .git, so it asks GitHub for the latest commit on main.
const el = document.getElementById('version');

async function text(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(r.status);
  return (await r.text()).trim();
}

async function fromGit() {
  const head = await text('.git/HEAD');
  if (!head.startsWith('ref: ')) return head; // detached HEAD: the hash itself
  const ref = head.slice(5);
  try { return await text(`.git/${ref}`); } catch { /* ref may be packed */ }
  const line = (await text('.git/packed-refs')).split('\n').find((l) => l.endsWith(` ${ref}`));
  if (!line) throw new Error('ref not found');
  return line.split(' ')[0];
}

async function fromGitHub() {
  const r = await fetch('https://api.github.com/repos/IllogicalDesigns/advent-7k2q9x/commits/main', { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(r.status);
  return (await r.json()).sha;
}

(async () => {
  let sha;
  try { sha = await fromGit(); } catch { try { sha = await fromGitHub(); } catch { return; } }
  if (/^[0-9a-f]{40}$/.test(sha)) { el.textContent = sha.slice(0, 7); el.hidden = false; }
})();
