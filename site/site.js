import GhostSelect from '/dist/ghost-select.js';

const THEMES = [['light', '#fff'], ['dark', '#17191f'], ['auto', 'linear-gradient(90deg,#fff 50%,#17191f 50%)'], ['paper', '#fbf8f1'],
  ['ocean', '#e1f1f4'], ['contrast', '#000'], ['minimal', 'transparent'], ['midnight', '#0d1424']];
document.getElementById('themes').innerHTML = THEMES.map(([t, c], i) =>
  `<label><input type="radio" name="theme" value="${t}"${i === 0 ? ' checked' : ''}><span><i style="background:${c}"></i>${t}</span></label>`).join('');

// local data with groups
const COUNTRIES = {
  'Middle East': ['United Arab Emirates', 'Saudi Arabia', 'Qatar', 'Oman', 'Kuwait', 'Bahrain', 'Jordan', 'Egypt'],
  'South Asia': ['India', 'Pakistan', 'Sri Lanka', 'Bangladesh', 'Nepal'],
  Europe: ['United Kingdom', 'France', 'Germany', 'España', 'Österreich', 'Ireland', 'Italy'],
  Americas: ['United States', 'Canada', 'México', 'Brasil', 'São Paulo State', 'Perú'],
  'Asia Pacific': ['Japan', 'Singapore', 'Malaysia', 'Australia', 'New Zealand'],
};
const country = document.getElementById('country');
for (const [region, names] of Object.entries(COUNTRIES)) {
  const g = document.createElement('optgroup');
  g.label = region;
  names.forEach(n => g.append(new Option(n, n.toLowerCase().replace(/\W+/g, '-'))));
  country.append(g);
}
country.prepend(new Option('', ''));
country.value = '';

// a simulated API: 1,000 products, 20 per page, 350 ms delay
const ADJ = ['Compact', 'Wireless', 'Smart', 'Classic', 'Pro', 'Eco', 'Ultra', 'Mini', 'Portable', 'Studio'];
const NOUN = ['Speaker', 'Lamp', 'Keyboard', 'Backpack', 'Kettle', 'Monitor', 'Chair', 'Headphones', 'Bottle', 'Camera'];
const PRODUCTS = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, name: `${ADJ[i % 10]} ${NOUN[Math.floor(i / 10) % 10]} ${Math.floor(i / 100) + 1}`, price: 9 + (i * 37) % 300 }));
const fakeApi = (query, { page, signal }) => new Promise((resolve, reject) => {
  const t = setTimeout(() => {
    const q = query.toLowerCase();
    const all = PRODUCTS.filter(p => p.name.toLowerCase().includes(q));
    resolve({ data: all.slice((page - 1) * 20, page * 20).map(p => ({ value: p.id, label: p.name, data: p })), current_page: page, last_page: Math.ceil(all.length / 20) });
  }, 350);
  signal.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')); });
});

const PEOPLE = [
  ['Aisha Rahman', 'Product designer', '#7c3aed', 'online'], ['Omar Haddad', 'Backend developer', '#0e7c86', 'away'],
  ['Priya Nair', 'Frontend developer', '#d35400', 'online'], ['Lucas Silva', 'Designer', '#2471a3', 'offline'],
  ['Fatima Ali', 'QA engineer', '#c2185b', 'online'], ['Chen Wei', 'DevOps', '#1e8449', 'away'], ['Sara Khan', 'Project manager', '#6c3483', 'online'],
].map(([name, role, color, status], i) => ({ value: `u${i + 1}`, label: name, data: { role, color, status } }));
const initials = n => n.split(' ').map(w => w[0]).join('').slice(0, 2);
const statusColor = { online: '#22c55e', away: '#f59e0b', offline: '#9ca3af' };
const personTemplate = {
  option: (o, { highlight }, { escape }) => `<span class="avatar" style="background:${escape(o.data.color)}">${escape(initials(o.label))}</span>
    <span class="person"><span>${highlight(o.label)}</span><small>${escape(o.data.role)}</small></span>
    <span class="dot" style="background:${statusColor[o.data.status]}" title="${escape(o.data.status)}"></span>`,
  item: (o, { escape }) => `<span class="avatar" style="background:${escape(o.data.color)};width:18px;height:18px;font-size:9px">${escape(initials(o.label))}</span>${escape(o.label)}`,
};

const show = (id, v) => { document.getElementById(id).textContent = `value: ${JSON.stringify(v)}`; };
const all = [];
const make = (sel, opts, out) => { const s = new GhostSelect(sel, { ...look(), ...opts, on: { change: v => out && show(out, v) } }); all.push(s); if (out) show(out, s.getValue()); return s; };
const look = () => ({ theme: document.querySelector('[name=theme]:checked').value, size: document.querySelector('[name=size]:checked').value });

make('#country', {}, 'out-country');
make('#skills', { create: true }, 'out-skills');
make('#products', { load: fakeApi, render: { option: (o, { highlight }, { escape }) => `<span class="gs-option-label">${highlight(o.label)}</span><small style="opacity:.7">AED ${escape(o.data.price)}</small>` } }, 'out-products');
make('#people', { options: PEOPLE, searchFields: ['label', 'role'], render: personTemplate, maxChips: 2 }, 'out-people');
make('#arabic', { lang: 'ar' });
make('#assignee', { options: PEOPLE, searchFields: ['label', 'role'], render: personTemplate });
make('#priority', { searchable: false });

document.getElementById('bar').addEventListener('change', () => {
  const { theme, size } = look();
  all.forEach(s => { s.setTheme(theme); s.wrap.dataset.gsSize = size; });
});
const modal = document.getElementById('modal');
document.getElementById('open-modal').addEventListener('click', () => modal.showModal());
document.getElementById('close-modal').addEventListener('click', () => modal.close());
