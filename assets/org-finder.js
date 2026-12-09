/* Unit Organization finder: searches every formation and element across the collections.
   The index (search.json, written by the build) loads on first use, not with the page. */
(() => {
  const input = document.getElementById('org-find');
  const list = document.getElementById('org-find-results');
  const status = document.getElementById('org-find-status');
  if (!input || !list || !status) return;
  let index = null, loading = null;
  const load = () => loading || (loading = fetch('search.json').then(r => r.json()).then(data => {
    const rows = [];
    data.formations.forEach(([c, id, title]) => rows.push({ title, href: data.collections[c][0] + '/#' + id, where: data.collections[c][1], formation: true }));
    data.elements.forEach(([title, f, path]) => {
      const [c, id, formation] = data.formations[f];
      rows.push({ title, href: data.collections[c][0] + '/#' + id + '/' + path, where: formation + ' · ' + data.collections[c][1], formation: false });
    });
    rows.forEach(row => { row.key = row.title.toLowerCase(); });
    index = rows;
  }).catch(() => { status.textContent = 'The finder could not load its index. Check your connection.'; }));
  const words = text => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const rank = (row, query, terms) => {
    if (!terms.every(term => row.key.includes(term))) return -1;
    let score = row.key === query ? 0 : row.key.startsWith(query) ? 1 : new RegExp('\\b' + terms[0].replace(/[^a-z0-9]/g, '')).test(row.key) ? 2 : 3;
    return score * 1000 + (row.formation ? 0 : 100) + Math.min(row.title.length, 99);
  };
  const show = () => {
    const query = input.value.trim().toLowerCase();
    while (list.firstChild) list.removeChild(list.firstChild);
    if (query.length < 2 || !index) { list.hidden = true; status.textContent = query.length && !index ? 'Loading…' : ''; return; }
    const terms = words(query);
    const hits = index.map(row => [rank(row, query, terms), row]).filter(([score]) => score >= 0).sort((a, b) => a[0] - b[0]);
    const seen = new Set();
    const shown = hits.filter(([, row]) => { const k = row.key + '|' + row.where; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 40);
    shown.forEach(([, row]) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = row.href;
      const strong = document.createElement('strong');
      strong.textContent = row.title;
      const small = document.createElement('small');
      small.textContent = (row.formation ? 'Formation · ' : 'In ') + row.where;
      a.append(strong, small);
      li.appendChild(a);
      list.appendChild(li);
    });
    list.hidden = !shown.length;
    status.textContent = hits.length ? hits.length + (hits.length === 1 ? ' match' : ' matches') + (hits.length > shown.length ? '; showing the first ' + shown.length : '') : 'No unit or element matches “' + input.value.trim() + '”.';
  };
  input.addEventListener('focus', () => { load(); }, { once: true });
  input.addEventListener('input', () => { if (index) show(); else load().then(show); });
})();
