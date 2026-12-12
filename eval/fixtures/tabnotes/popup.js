let host = null;
const $ = id => document.getElementById(id);

function render(list) {
  const ul = $('notes');
  ul.replaceChildren();
  ul.classList.toggle('empty', list.length === 0);
  if (!list.length) { ul.textContent = 'No notes for this site yet'; return; }
  for (const text of list) { const li = document.createElement('li'); li.className = 'note'; li.textContent = text; ul.append(li); }
}

async function load() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  host = tab?.url ? new URL(tab.url).hostname : 'unknown';
  $('host').textContent = host;
  const { notes = {} } = await chrome.storage.local.get('notes');
  render(notes[host] ?? []);
  document.body.dataset.ready = 'true';
}

$('save').addEventListener('click', async () => {
  const text = $('note').value.trim();
  if (!text) { $('status').textContent = 'Write something first'; return; }
  const { notes = {} } = await chrome.storage.local.get('notes');
  notes[host] = [...(notes[host] ?? []), text];
  await chrome.storage.local.set({ notes });
  $('note').value = '';
  render(notes[host]);
  $('status').textContent = 'Saved ✓';
  document.body.classList.add('saved');
});

load();
