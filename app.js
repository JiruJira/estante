import { readText, safeLink, fanficTitle, extraTitle, wordCount } from './formats.js';
import { client, checked, cloudFields, listWorks, writeFields, uploadRevision, deleteCloudWork, signupRedirect, recoveryRedirect } from './cloud.js';

const $ = id => document.getElementById(id);
const recoveryRequested = new URLSearchParams(location.search).has('recover');
const recoveryLink = new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery';
let api;
let owner = localStorage.getItem('estante-account');
let recovering = false;
let syncing = false;
let syncTimer;
let syncRequested = false;
if (navigator.onLine && (owner || location.hash || recoveryRequested)) {
  try {
    api = await client();
    api.auth.onAuthStateChange((event,session) => {
      if (event === 'PASSWORD_RECOVERY' && session) recovering = true;
    });
    const session = await checked(api.auth.getSession());
    owner = session.session?.user.id || null;
    recovering ||= Boolean(session.session && (recoveryLink || sessionStorage.getItem('estante-recovery') === session.session.user.id));
    if (owner) localStorage.setItem('estante-account',owner);
    else localStorage.removeItem('estante-account');
  } catch { /* An existing account can still open its local library offline. */ }
}
const signedIn = Boolean(owner);
const autoSyncKey = 'estante-auto-sync-' + owner;
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const bookFields = { title:'Title', author:'Author', genre:'Genre', words:'Word count', chapters:'Chapters' };
const ficFields = { title:'Title', author:'Author', fandom:'Fandom', characters:'Characters', ship:'Ship', tags:'Tags', rating:'Rating', warnings:'Archive warnings', words:'Word count', chapters:'Chapters', link:'Original link' };
const filtersByArea = { books:['author','genre'], fics:['fandom','characters','ship','tags','rating','warnings'] };
const icons = {
  sync:'<path d="M19.5 8a8 8 0 0 0-13.4-2L4 8m0-5v5h5m-4.5 8a8 8 0 0 0 13.4 2L20 16m0 5v-5h-5"/>',
  settings:'<path d="m10 2-.6 2.6-2 .9L5 4l-2 2 1.5 2.4-.9 2L1 11v2l2.6.6.9 2L3 18l2 2 2.4-1.5 2 .9L10 22h3l.6-2.6 2-.9L18 20l2-2-1.5-2.4.9-2L22 13v-2l-2.6-.6-.9-2L20 6l-2-2-2.4 1.5-2-.9L13 2z"/><circle cx="11.5" cy="12" r="3"/>',
  shelf:'<rect x="3" y="4" width="4" height="16" rx="1"/><rect x="8" y="4" width="4" height="16" rx="1"/><path d="m14 5 4-1 4 15-4 1z"/>',
  book:'<path d="M12 6v14m0-14C9 4 6 4 3 5v13c3-1 6-1 9 2 3-3 6-3 9-2V5c-3-1-6-1-9 1Z"/>',
  pen:'<path d="m4 20 2-6L17 3l4 4-11 11-6 2Zm11-15 4 4M6 14l4 4"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  filter:'<path d="M4 7h16M7 12h10m-7 5h4"/><circle cx="8" cy="7" r="2" fill="var(--surface)"/><circle cx="14" cy="12" r="2" fill="var(--surface)"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list:'<path d="M9 5h12M9 12h12M9 19h12M3 5h2m-2 7h2m-2 7h2"/>',
  vertical:'<rect x="7" y="3" width="10" height="8" rx="1"/><rect x="7" y="13" width="10" height="8" rx="1"/>',
  horizontal:'<rect x="3" y="6" width="8" height="12" rx="1"/><rect x="13" y="6" width="8" height="12" rx="1"/>',
  covers:'<rect x="7" y="4" width="10" height="16" rx="1"/><path d="M4 6H2v12h2m16-12h2v12h-2"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  back:'<path d="M19 12H5m0 0 7-7m-7 7 7 7"/>',
  previous:'<path d="m15 5-7 7 7 7"/>',
  next:'<path d="m9 5 7 7-7 7"/>',
  bookmark:'<path d="M6 4h12v16l-6-4-6 4z"/>',
  jump:'<path d="M6 4h10v16l-5-4-5 4zm13 4h3m-2-2 2 2-2 2"/>',
  play:'<path d="m9 5 11 7-11 7z"/>',
  theme:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon:'<path d="M20 14a8 8 0 1 1-10-10 7 7 0 0 0 10 10z"/>',
  ascending:'<path d="M6 20V4M2.5 7.5 6 4l3.5 3.5M12 7h4m-4 5h7m-7 5h10"/>',
  descending:'<path d="M6 4v16m-3.5-3.5L6 20l3.5-3.5M12 7h4m-4 5h7m-7 5h10"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  trash:'<path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"/>',
  uploadCloud:'<path d="M7 17H5a4 4 0 0 1-.6-8A6 6 0 0 1 16 8a4.5 4.5 0 0 1 2 9h-1m-5 4V11m-4 4 4-4 4 4"/>',
  downloadCloud:'<path d="M7 17H5a4 4 0 0 1-.6-8A6 6 0 0 1 16 8a4.5 4.5 0 0 1 2 9h-1m-5-6v10m-4-4 4 4 4-4"/>',
  check:'<path d="m5 12 5 5L19 7"/>'
};
function icon(name) {
  const template = document.createElement('template');
  template.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  return template.content.firstElementChild;
}
function iconButton(button,name,label) {
  button.classList.add('icon-button');
  button.title = label;
  button.setAttribute('aria-label',label);
  button.replaceChildren(icon(name));
  return button;
}
for (const [id,name,label] of [['filter','filter','Filters'],['back','back','Library'],['prev','previous','Previous'],['next','next','Next'],['mark','bookmark','Bookmark position'],['goMark','jump','Go to bookmark'],['smaller','minus','Decrease size'],['larger','plus','Increase size']]) {
  iconButton($(id),name,label);
}
$('searchIcon').append(icon('search'));

$('libraryThemeIcon').append(icon('theme'));
document.querySelector('[data-area=books]').prepend(icon('book'));
document.querySelector('[data-area=fics]').prepend(icon('pen'));
iconButton($('import'),'plus','Import file');
iconButton($('readerSearch'),'search','Search in text');
iconButton($('referenceClose'),'close','Close reference');
iconButton($('remove'),'trash','Remove work');
iconButton($('cancel'),'close','Cancel');
iconButton($('edit').querySelector('button[type=submit]'),'check','Save');
for (const [mode,label] of [['vertical','Vertical scrolling'],['horizontal','Horizontal paging']]) {
  iconButton($(mode),mode,label).onclick = () => changeMode(mode);
}
function openLibrary(name) {
  return new Promise((resolve,reject) => {
  const request = indexedDB.open(name,1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('works', {keyPath:'id'});
    request.result.createObjectStore('files');
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
  });
}
const db = openLibrary(owner ? 'estante-account-' + owner : 'estante-v1');
function scheduleSync(force = false) {
  if (!signedIn || (!force && localStorage.getItem(autoSyncKey) === 'off')) return;
  syncRequested ||= force;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => syncLibrary(),800);
}
async function syncLibrary(manual = false) {
  if (!signedIn || active || recovering || $('details').open || storageBusy) return;
  if (syncing) { syncRequested = true; return; }
  if (!navigator.onLine) { if (manual) notify('Connect to the internet to sync.'); return; }
  syncing = true;
  syncRequested = false;
  try {
    const connection = await client();
    const {session} = await checked(connection.auth.getSession());
    if (session?.user.id !== owner) throw Error('Sign in again to sync your library.');
    const states = await transact(['works'],'readonly',tx => tx.objectStore('works').getAll());
    for (const work of states) {
      if (work.cloudRemoved) continue;
      if (work.pendingCloud) {
        const existing = await checked(connection.from('estante_works').select('details,deleted').eq('owner_id',owner).eq('id',work.id).maybeSingle());
        if (existing?.deleted) continue;
        const file = await transact(['files'],'readonly',tx => tx.objectStore('files').get(work.id));
        if (!file) continue;
        const path = existing?.details.filePath || await uploadRevision(connection,owner,work,file);
        await acknowledgeSync(work,path);
      } else if (work.cloudPath && work.dirtyCloud && Object.keys(work.dirtyCloud).length) {
        if (await writeFields(connection,owner,work.id,cloudFields(work.dirtyCloud))) await acknowledgeSync(work);
      }
    }
    const remote = await listWorks(connection,owner);
    for (const row of remote) await mergeCloudRow(connection,row);
    works = await loadLibrary();
    if (!active) refreshLibrary();
    if ($('manageLibrary').open) renderManagedWorks();
    if (manual) notify('Library synced.');
  } catch (error) {
    notify(error.message || 'Could not sync your library.');
  } finally {
    syncing = false;
    if (syncRequested) scheduleSync(true);
  }
}
function acknowledgeSync(snapshot,path) {
  return transact(['works'],'readwrite',tx => {
    const records = tx.objectStore('works');
    const request = records.get(snapshot.id);
    request.onsuccess = () => {
      const record = request.result;
      if (!record || record.cloudRemoved) return;
      if (path) { record.cloudPath = path; delete record.pendingCloud; }
      for (const [key,value] of Object.entries(snapshot.dirtyCloud || {})) {
        if (JSON.stringify(record.dirtyCloud?.[key]) === JSON.stringify(value)) delete record.dirtyCloud[key];
      }
      records.put(record);
    };
  });
}
async function mergeCloudRow(connection,row) {
  const before = await transact(['works'],'readonly',tx => tx.objectStore('works').get(row.id));
  const {filePath,...details} = row.details;
  let replacement;
  if (!row.deleted && before?.cloudPath && before.cloudPath !== filePath && !before.noOfflineCopy) {
    replacement = await checked(connection.storage.from('estante-works').download(filePath));
  }
  await transact(['works','files'],'readwrite',tx => {
    const records = tx.objectStore('works');
    const request = records.get(row.id);
    request.onsuccess = () => {
      const record = request.result;
      if (row.deleted) {
        if (row.details.removeEverywhere || !record || record.noOfflineCopy) {
          tx.objectStore('files').delete(row.id);
          removeLocalRecord(records,{id:row.id});
        }
        else records.put({...record,cloudRemoved:true,cloudPath:undefined,pendingCloud:undefined,dirtyCloud:undefined});
        return;
      }
      if (!filePath || record?.hiddenGuest || record?.cloudRemoved || record?.pendingCloud) return;
      if (record?.cloudPath && before?.cloudPath !== record.cloudPath) return;
      if (replacement) tx.objectStore('files').put(replacement,row.id);
      records.put({...record,...details,...row.position,...record?.dirtyCloud,id:row.id,cloudPath:filePath,
        noOfflineCopy:record?.noOfflineCopy ?? !record});
    };
  });
}
function removeLocalRecord(records,work) {
  if (signedIn && work?.id) records.put({id:work.id,hiddenGuest:true});
  else if (work?.id) records.delete(work.id);
}
async function includeGuestWorks() {
  const guest = await openLibrary('estante-v1');
  try {
    const snapshot = await new Promise((resolve,reject) => {
      const tx = guest.transaction(['works','files']);
      const works = tx.objectStore('works').getAll();
      const keys = tx.objectStore('files').getAllKeys();
      const files = tx.objectStore('files').getAll();
      tx.oncomplete = () => resolve({works:works.result,files:new Map(keys.result.map((id,index) => [id,files.result[index]]))});
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || Error('Could not read guest works.'));
    });
    await transact(['works','files'],'readwrite',tx => {
      const records = tx.objectStore('works');
      const files = tx.objectStore('files');
      for (const work of snapshot.works) {
        const file = snapshot.files.get(work.id);
        if (!file) continue;
        const check = records.getKey(work.id);
        check.onsuccess = () => {
          if (check.result !== undefined) return;
          records.add({...work,guestWork:true});
          files.add(file,work.id);
        };
      }
    });
  } finally { guest.close(); }
}
$('copyGuestWorks').prepend(icon('uploadCloud'));
$('copyGuestWorks').onclick = async () => {
  if (!signedIn) return;
  const button = $('copyGuestWorks');
  button.disabled = true;
  try {
    if (!await queueGuestUpload()) {
      showAccountMessage('No available files to sync','Guest works already synced or removed are skipped.');
      return;
    }
    if (!navigator.onLine) {
      showAccountMessage('Sync queued','Connect to the internet to finish syncing your guest library.');
      return;
    }
    await syncLibrary(true);
  } catch (error) { notify(error.message || 'Could not sync guest works.'); }
  finally { button.disabled = false; }
};
function canUploadGuest(work) {
  return work.guestWork && !work.hiddenGuest && !work.cloudPath && !work.cloudRemoved && !work.noOfflineCopy;
}
async function queueGuestUpload(ids) {
  let pending = 0;
  await transact(['works'],'readwrite',tx => {
    const cursor = tx.objectStore('works').openCursor();
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      const work = row.value;
      if (canUploadGuest(work) && (!ids || ids.has(work.id))) {
        row.update({...work,pendingCloud:true});
        pending++;
      }
      row.continue();
    };
  });
  return pending;
}
async function transact(stores, mode, action) {
  const connection = await db;
  return new Promise((resolve,reject) => {
    const transaction = connection.transaction(stores, mode);
    const request = action(transaction);
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onabort = () => reject(transaction.error || Error('Library update canceled.'));
    transaction.onerror = () => reject(transaction.error);
  });
}
const save = async (work,keys) => {
  await transact(['works'],'readwrite',tx => {
    const store = tx.objectStore('works');
    const request = store.get(work.id);
    request.onsuccess = () => {
      if (!request.result) return;
      const changes = Object.fromEntries(keys.map(key => [key,work[key]]));
      const updated = {...request.result,...changes};
      if (signedIn && !updated.cloudRemoved) {
        updated.dirtyCloud = {...updated.dirtyCloud,...cloudSerializable(changes)};
      }
      store.put(updated);
    };
  });
  scheduleSync();
};
function cloudSerializable(changes) {
  return Object.fromEntries(Object.entries(changes).map(([key,value]) => [key,value ?? null]));
}
async function loadLibrary() {
  const available = [];
  await transact(['works','files'],'readwrite', tx => {
    const files = tx.objectStore('files').getAllKeys();
    files.onsuccess = () => {
      const ids = new Set(files.result);
      const records = tx.objectStore('works').openCursor();
      records.onsuccess = () => {
        const record = records.result;
        if (!record) return;
        if (record.value.hiddenGuest) { record.continue(); return; }
        if (ids.has(record.primaryKey) || (signedIn && record.value.cloudPath)) {
          const work = record.value;
          if (work.area === 'fics' && !work.titleEdited) {
            const title = fanficTitle(work.title,work.author,work.fandom);
            if (title && title !== work.title) {
              work.title = title;
              record.update(work);
            }
          }
          available.push(work);
        } else record.delete();
        record.continue();
      };
    };
  });
  return available.reverse();
}
let works = [];
let area = localStorage.getItem('area') === 'fics' ? 'fics' : 'books';
let active = null;
let editing = null;
let noticeTimer;
const criteria = {books:{},fics:{}};
const normalize = value => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const values = (work,key) => String(work[key] || '').split(/\s*•\s*/).map(value => value.trim()).filter(Boolean);
const views = {grid:'Grid',list:'List',covers:'Covers'};
const defaultDirections = {title:'asc',added:'desc',edited:'desc',progress:'desc'};
const titleOrder = new Intl.Collator('en',{sensitivity:'base',numeric:true});
const additionDate = new Intl.DateTimeFormat('en',{dateStyle:'short'});
let sort = 'title';
let sortDirection = 'asc';
function setSort(key,direction) {
  sort = Object.hasOwn(defaultDirections,key) ? key : 'title';
  sortDirection = direction === 'asc' || direction === 'desc' ? direction : defaultDirections[sort];
  localStorage.setItem('sort-' + area,sort);
  localStorage.setItem('sort-direction-' + area,sortDirection);
  $('sort').value = sort;
  const ascending = sortDirection === 'asc';
  const order = sort === 'title' ? (ascending ? 'A a Z' : 'Z a A')
    : sort === 'progress' ? (ascending ? 'least read first' : 'most read first')
    : (ascending ? 'oldest first' : 'newest first');
  iconButton($('sortDirection'),ascending ? 'ascending' : 'descending',`Reverse order (atual: ${order})`);
  render();
}
function compareWorks(left,right) {
  const direction = sortDirection === 'asc' ? 1 : -1;
  const byTitle = titleOrder.compare(left.title,right.title) || left.id.localeCompare(right.id);
  if (sort === 'title') return byTitle*direction;
  if (sort === 'progress' && !!left.completed !== !!right.completed) return (Number(!!right.completed)-Number(!!left.completed))*direction;
  const field = {added:'addedAt',edited:'editedAt',progress:'progress'}[sort];
  const difference = (Number(left[field]) || 0)-(Number(right[field]) || 0);
  return (difference || byTitle)*direction;
}
$('sort').onchange = () => setSort($('sort').value);
$('sortDirection').onclick = () => setSort(sort,sortDirection === 'asc' ? 'desc' : 'asc');
let view = 'grid';
const viewButtons = Object.entries(views).map(([name,label]) => {
  const button = iconButton(make('button'),name,label);
  button.onclick = () => setView(name);
  $('views').append(button);
  return [name,button];
});
function setView(name) {
  view = Object.hasOwn(views,name) ? name : 'grid';
  localStorage.setItem('view-' + area,view);
  for (const [key,button] of viewButtons) button.setAttribute('aria-pressed',key === view);
  render();
}

function renderFilters() {
  const fields = area === 'books' ? bookFields : ficFields;
  const shelf = works.filter(work => work.area === area);
  const panel = $('filters');
  const expanded = new Set([...panel.querySelectorAll('details[open]')].map(group => group.dataset.field));
  panel.replaceChildren();
  const columns = make('div',null,'filter-columns');
  for (const key of filtersByArea[area]) {
    const options = [...new Set(shelf.flatMap(work => values(work,key)))].sort((a,b) => a.localeCompare(b,'en'));
    const selected = criteria[area][key] || [];
    if (!options.length && !selected.length) continue;
    const group = make('details',null,'filter-group');
    group.dataset.field = key;
    group.open = expanded.has(key);
    const label = make('summary',fields[key]);
    const input = make('input');
    input.id = 'facet-' + key;
    input.setAttribute('aria-label',fields[key]);
    input.placeholder = 'Search and select';
    input.setAttribute('list',input.id+'-options');
    input.autocomplete = 'off';
    const suggestions = make('datalist');
    suggestions.id = input.id + '-options';
    suggestions.append(...options.filter(option => !selected.some(rule => rule.value === option)).map(option => new Option(option,option)));
    const add = iconButton(make('button'),'plus','Include ' + fields[key]);
    const exclude = iconButton(make('button'),'minus','Exclude ' + fields[key]);
    add.classList.add('include-rule');
    exclude.classList.add('exclude-rule');
    function addFilter(mode) {
      const value = options.find(option => normalize(option) === normalize(input.value.trim()));
      if (!value) { input.setCustomValidity('Select a value from the library.'); input.reportValidity(); return; }
      criteria[area][key] = [...selected.filter(rule => rule.value !== value),{value,mode}];
      renderFilters();
      render();
      $(input.id)?.focus();
    }
    input.oninput = () => input.setCustomValidity('');
    input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); addFilter('include'); } };
    add.onclick = () => addFilter('include');
    exclude.onclick = () => addFilter('exclude');
    const row = make('div',null,'filter-inputs');
    row.append(input,suggestions,add,exclude);
    group.append(label,row);
    const chips = make('div',null,'chips');
    for (const rule of selected) {
      const excluded = rule.mode === 'exclude';
      const button = make('button',rule.value,'chip');
      button.prepend(icon(excluded ? 'minus' : 'plus'));
      button.classList.add(excluded ? 'exclude-rule' : 'include-rule');
      button.title = 'Remove ' + (excluded ? 'excluded' : 'included') + ' filter';
      button.setAttribute('aria-label',button.title + ': ' + rule.value);
      button.onclick = () => {
        criteria[area][key] = selected.filter(item => item !== rule);
        renderFilters();
        render();
        $(input.id)?.focus();
      };
      chips.append(button);
    }
    group.append(chips);
    columns.append(group);
  }
  if (!columns.childElementCount) panel.append(make('p','Filters appear when your library contains matching metadata.'));
  else panel.append(columns);
}

function notify(message) {
  clearTimeout(noticeTimer);
  $('notice').textContent = message;
  $('notice').hidden = false;
  noticeTimer = setTimeout(() => $('notice').hidden = true, 4800);
}

const themeNames = {light:'Light',sepia:'Sepia',neon:'Neon',dark:'Dark'};
const themeIcon = value => icon(value === 'neon' || value === 'dark' ? 'moon' : 'theme');
const themeMenus = [];
for (const id of ['theme']) {
  const select = $(id);
  if (!HTMLElement.prototype.showPopover) continue;
  const trigger = make('button',null,'icon-button theme-trigger');
  trigger.type = 'button';
  const menu = make('div',null,'theme-options');
  menu.id = id + '-choices';
  menu.setAttribute('popover','manual');
  trigger.setAttribute('aria-controls',menu.id);
  trigger.setAttribute('aria-expanded','false');
  for (const [value,label] of Object.entries(themeNames)) {
    const button = make('button',null,'icon-button');
    button.type = 'button';
    button.dataset.value = value;
    button.setAttribute('aria-label',label);
    button.title = label;
    button.append(themeIcon(value));
    button.onclick = () => { theme(value,id === 'theme'); menu.hidePopover(); trigger.focus(); };
    menu.append(button);
  }
  document.addEventListener('click',event => {
    if (menu.matches(':popover-open') && !menu.contains(event.target) && !trigger.contains(event.target)) menu.hidePopover();
  });
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape' && menu.matches(':popover-open')) { menu.hidePopover(); trigger.focus(); }
  });
  trigger.onclick = () => {
    if (menu.matches(':popover-open')) { menu.hidePopover(); return; }
    const box = trigger.getBoundingClientRect();
    menu.style.top = box.bottom + 6 + 'px';
    menu.style.left = Math.max(4,Math.min(innerWidth-54,box.right-49)) + 'px';
    menu.showPopover();
    menu.querySelector('[aria-pressed=true]')?.focus();
  };
  menu.addEventListener('toggle',event => trigger.setAttribute('aria-expanded',event.newState === 'open'));
  select.closest('label').replaceWith(trigger,menu);
  themeMenus.push({trigger,menu});
}
function theme(value, remember = true) {
  if (!['light','sepia','dark','neon'].includes(value)) value = 'light';
  document.documentElement.dataset.theme = value;
  $('brandLogo').src = 'assets/logo-' + (value === 'neon' ? 'dark' : value) + '.svg';
  for (const id of ['theme']) if ($(id)) $(id).value = value;
  for (const {trigger,menu} of themeMenus) {
    trigger.dataset.value = value;
    trigger.setAttribute('aria-label','Theme: ' + themeNames[value]);
    trigger.title = 'Theme: ' + themeNames[value];
    trigger.replaceChildren(themeIcon(value));
    for (const button of menu.children) button.setAttribute('aria-pressed',button.dataset.value === value);
  }
  if (remember) localStorage.setItem('theme', value);
}
for (const id of ['theme']) if ($(id)) $(id).onchange = event => theme(event.target.value,id === 'theme');
theme(localStorage.getItem('theme') || 'light');

function pickArea(value) {
  area = value;
  document.querySelector('.tabs').dataset.active = area;
  localStorage.setItem('area', area);
  document.querySelectorAll('[data-area]').forEach(button => button.setAttribute('aria-pressed', button.dataset.area === area));
  $('files').accept = '.pdf,.epub,.docx,.html,.htm';
  $('search').value = '';

  setSort(localStorage.getItem('sort-' + area),localStorage.getItem('sort-direction-' + area));
  setView(localStorage.getItem('view-' + area));
  renderFilters();
}
document.querySelectorAll('[data-area]').forEach(button => button.onclick = () => pickArea(button.dataset.area));
$('search').oninput = render;
$('filter').onclick = () => {
  $('filters').hidden = !$('filters').hidden;
  $('filter').setAttribute('aria-expanded', !$('filters').hidden);
  if (!$('filters').hidden) renderFilters();
};
$('import').onclick = () => $('files').click();

function render() {
  const shelf = works.filter(work => work.area === area);
  const recent = shelf.filter(work => work.opened && !work.completed).sort((a,b) => b.opened - a.opened)[0];
  $('resume').hidden = !recent;
  if (recent) {
    const heading = make('div');
    const position = recent.resumePosition || (recent.format === 'pdf' ? 'P ' : 'CH ') + ((recent.index || 0) + 1);
    heading.append(make('small',position),make('h2',recent.title));
    heading.title = recent.title;
    const progress = make('progress',null,'book-progress');
    setProgress(progress,recent.progress);
    const button = iconButton(make('button'),'play','Resume');
    button.onclick = () => open(recent);
    $('resume').replaceChildren(progress,heading,button);
  }
  const query = normalize($('search').value.trim());
  const found = shelf.filter(work => normalize([work.title,work.author,...(area === 'fics' ? [work.fandom,work.characters,work.ship,work.tags] : [work.genre])].filter(Boolean).join(' ')).includes(query)
    && Object.entries(criteria[area]).every(([key,rules]) => {
      const present = new Set(values(work,key));
      return rules.every(rule => present.has(rule.value) === (rule.mode === 'include'));
    })).sort(compareWorks);
  const filterCount = Object.values(criteria[area]).flat().length;
  $('filter').classList.toggle('has-filters',filterCount > 0);
  $('filter').setAttribute('aria-label',filterCount ? `Filters (${filterCount} actives)` : 'Filters');
  $('count').textContent = found.length === 1 ? '1 work' : found.length + ' works';
  $('additionNote').hidden = sort !== 'added' || !found.some(work => !work.addedAt);
  $('items').className = found.length ? view : '';
  if (!found.length) {
    const empty = make('div',null,'empty');
    const symbol = make('span');
    symbol.append(icon('shelf'));
    empty.append(symbol,make('h2',shelf.length ? 'No results' : 'Your shelf starts here'),
      make('p',shelf.length ? 'Try adjusting the search or filters.' : area === 'books' ? 'Import a PDF, EPUB, DOCX, or HTML book.' : 'Import fanfiction in PDF, EPUB, DOCX, or HTML.'));
    $('items').replaceChildren(empty);
    return;
  }
  $('items').replaceChildren(...found.map(work => {
    const card = make('article',null,'book');
    const cover = make('div',null,'cover');
    cover.setAttribute('aria-hidden','true');
    cover.dataset.format = work.format;
    if (work.cover) {
      const image = make('img');
      image.src = work.cover;
      image.alt = '';
      image.loading = 'lazy';
      cover.append(image,make('span',work.format.toUpperCase(),'cover-format'));
    } else cover.append(make('span',work.format.toUpperCase(),'format-label'),make('strong',work.title));
    const openCard = make('button',null,'open-card');
    openCard.type = 'button';
    openCard.setAttribute('aria-label','Read ' + work.title);
    bindCardActions(openCard,work);
    const info = make('div',null,'info');
    info.append(make('strong',work.title),make('p',[work.author, work.area === 'books' ? work.genre : work.fandom].filter(Boolean).join(' · ')));
    if (sort === 'added') info.append(make('p',work.addedAt
      ? `Added on ${additionDate.format(work.addedAt)}`
      : 'Date added unknown'));
    const progress = make('progress',null,'book-progress');
    setProgress(progress,work.completed ? 100 : work.progress);
    if (work.completed) {
      const done = make('span',null,'completed-badge');
      done.title = 'Reading completed';
      done.append(icon('check'));
      cover.append(done);
    }
    card.append(openCard,progress,cover,info);
    return card;
  }));
}
function bindCardActions(button,work) {
  let timer, origin, held = false;
  const cancel = () => clearTimeout(timer);
  button.title = 'Hold or press Shift+Enter for work details';
  button.onpointerdown = event => {
    if (event.button !== 0) return;
    held = false;
    origin = [event.clientX,event.clientY];
    timer = setTimeout(() => { held = true; edit(work); },500);
  };
  button.onpointermove = event => {
    if (origin && Math.hypot(event.clientX-origin[0],event.clientY-origin[1]) > 10) cancel();
  };
  for (const name of ['pointerup','pointercancel','pointerleave']) button.addEventListener(name,cancel);
  button.oncontextmenu = event => { event.preventDefault(); cancel(); if (!held) { held = true; edit(work); } };
  button.onkeydown = event => {
    if (event.key === 'Enter' && event.shiftKey) { event.preventDefault(); edit(work); }
  };
  button.onclick = event => { if (!held || event.detail === 0) open(work); held = false; };
}
function setProgress(bar,value) {
  const percentage = Math.min(100,Math.max(0,Number(value) || 0));
  bar.max = 100;
  bar.value = percentage;
  bar.setAttribute('aria-label',`Reading progress, ${Math.round(percentage)}%`);
  bar.title = `${Math.round(percentage)}% read`;
}

const statsKeys = ['words','chapters','statsVersion'];
function storeStats(work,metadata) {
  if (metadata.words != null) work.words = metadata.words;
  if (metadata.chapters != null) work.chapters = metadata.chapters;
  work.statsVersion = 3;
  return save({...work},statsKeys);
}
const needsStats = work => !work.statsVersion || (work.statsVersion < 3 && ['html','epub'].includes(work.format));
async function textMetadata(file,format,area) {
  const parsed = await readText(file,format,area);
  parsed.urls.forEach(url => URL.revokeObjectURL(url));
  return parsed.metadata;
}

const getFormat = name => name.toLowerCase().split('.').pop().replace(/^htm$/, 'html');
$('files').onchange = async () => {
  const picked = [...$('files').files];
  const destination = area;
  $('files').value = '';
  let imported = 0;
  let movedToFics = false;
  const failures = [];
  for (const file of picked) {
    const format = getFormat(file.name);
    if (!['pdf','epub','docx','html'].includes(format)) {
      failures.push(file.name);
      continue;
    }
    try {
      const metadata = format === 'pdf' ? await pdfMetadata(file).catch(() => ({})) : await textMetadata(file,format,destination);
      const fallback = file.name.replace(/\.[^.]+$/, '');
      const shelf = metadata.archiveExport ? 'fics' : destination;
      const title = shelf === 'fics' ? fanficTitle(metadata.title || fallback,metadata.author,metadata.fandom) : metadata.title || fallback;
      const work = { ...metadata, id:crypto.randomUUID(), area:shelf, format, title, addedAt:Date.now(), statsVersion:format === 'pdf' ? undefined : 3, characterMetadata:shelf === 'fics' };
      await transact(['works','files'],'readwrite', tx => {
        tx.objectStore('files').put(file,work.id);
        if (signedIn) work.pendingCloud = true;
        tx.objectStore('works').put(work);
      });
      works.unshift(work);
      movedToFics ||= shelf !== destination;
      imported++;
    } catch { failures.push(file.name); }
  }
  if (imported && signedIn) scheduleSync(true);
  if (movedToFics) pickArea('fics');
  else refreshLibrary();
  if (picked.length) notify([imported ? `${imported} file(s) imported.` : '', failures.length ? 'Failed to import: ' + failures.join(', ') : ''].filter(Boolean).join(' '));
};

iconButton($('replaceWork'),'sync','Update work');
$('replaceWork').onclick = () => $('replacementFile').click();
$('completedWork').onchange = async event => {
  const work = editing;
  if (!work) return;
  const control = event.target;
  control.disabled = true;
  try {
    const completed = control.checked;
    const completedChangedAt = Date.now();
    const opened = !completed && work.opened && work.completedChangedAt &&
      !works.some(other => other.id !== work.id && other.area === work.area && other.opened > work.completedChangedAt)
      ? completedChangedAt : work.opened;
    const status = {completed,completedChangedAt,opened};
    await save({...work,...status},Object.keys(status));
    Object.assign(work,status);
    refreshLibrary();
  } catch { control.checked = !!work.completed; notify('Could not save reading status.'); }
  finally { control.disabled = false; }
};
$('replacementFile').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  const work = editing;
  if (!file || !work) return;
  const format = getFormat(file.name);
  if (!['pdf','epub','docx','html'].includes(format)) { notify('Choose a PDF, EPUB, DOCX, or HTML file.'); return; }
  const confirmUpdate = $('replaceConfirm');
  $('replacementName').textContent = 'Replace “' + work.title + '” with “' + file.name + '”?';
  $('keepBookmarkLabel').hidden = !work.marker;
  $('keepBookmark').checked = Boolean(work.marker);
  confirmUpdate.returnValue = '';
  const decision = new Promise(resolve => confirmUpdate.addEventListener('close',() => resolve(confirmUpdate.returnValue),{once:true}));
  confirmUpdate.showModal();
  if (await decision !== 'update') return;
  const keepBookmark = $('keepBookmark').checked;
  const button = $('replaceWork');
  button.disabled = true;
  try {
    const metadata = format === 'pdf' ? await pdfMetadata(file) : await textMetadata(file,format,work.area);
    const updated = {...work,format,editedAt:Date.now(),statsVersion:format === 'pdf' ? undefined : 3,
      index:0,fraction:0,progress:0,chapterTitle:undefined,textAnchor:undefined,textComplete:undefined,resumePosition:undefined};
    for (const field of ['author','fandom','characters','ship','tags','rating','warnings','words','chapters','link']) updated[field] = metadata[field];
    if (!work.titleEdited && metadata.title) updated.title = metadata.title;
    updated.marker = keepBookmark && work.marker ? {...work.marker,textAnchor:undefined,textComplete:undefined} : undefined;
    if (work.cloudPath && !work.cloudRemoved) {
      updated.cloudPath = await uploadRevision(await client(),owner,updated,file,true);
      delete updated.dirtyCloud;
    } else if (signedIn && !work.cloudRemoved && !work.guestWork) updated.pendingCloud = true;
    await transact(['works','files'],'readwrite',tx => {
      const records = tx.objectStore('works');
      const request = records.getKey(work.id);
      request.onsuccess = () => {
        if (request.result === undefined) { tx.abort(); return; }
        const files = tx.objectStore('files');
        if (!work.noOfflineCopy) files.put(file,work.id);

        records.put(updated);
      };
    });
    works = works.map(item => item.id === work.id ? updated : item);
    if (editing === work && $('details').open) $('details').close();
    refreshLibrary();
    scheduleSync(true);
    notify('Work updated.');
  } catch (error) { notify(error.message || 'Could not update the work.'); }
  finally { button.disabled = false; }
};
const metadataChipObserver = new ResizeObserver(entries => {
  const range = document.createRange();
  for (const {target} of entries) {
    range.selectNodeContents(target);
    target.classList.toggle('multiline',range.getClientRects().length > 1);
  }
});
function metadataChips(items) {
  const list = make('ul',null,'chips metadata-chips');
  for (const value of items) {
    const chip = make('li',value,'chip');
    list.append(chip);
    metadataChipObserver.observe(chip);
  }
  return list;
}
$('details').addEventListener('close',() => { metadataChipObserver.disconnect(); scheduleSync(syncRequested); });
function edit(work) {
  editing = work;
  $('completedWork').checked = !!work.completed;
  const fields = work.area === 'books' ? bookFields : ficFields;
  $('fields').replaceChildren(...Object.entries(fields).map(([key,label]) => {
    const row = make('div',null,'field');
    if (key === 'title' || (key === 'genre' && work.area === 'books')) {
      const field = make('label',label);
      const input = make('input');
      input.name = key;
      input.value = work[key] || '';
      input.required = key === 'title';
      field.append(input);
      row.append(field);
    } else {
      row.append(make('span',label,'field-label'));
      if (['tags','fandom','characters','ship','warnings','rating'].includes(key) && values(work,key).length) {
        row.append(metadataChips(values(work,key)));
        if (key === 'tags') row.classList.add('field-wide');
      } else if (key !== 'link' || !safeLink(work.link)) {
        const display = make('p',key === 'link' ? '—' : work[key] || '—');
        display.dataset.field = key;
        row.append(display);
      }
    }
    if (key === 'link' && safeLink(work.link)) {
      const link = make('a','Open original work');
      link.href = safeLink(work.link);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      row.append(link);
    }
    return row;
  }));
  const cover = make('div',null,'field field-wide cover-field');
  const label = make('label','Cover');
  const upload = make('input');
  upload.name = 'cover';
  upload.type = 'file';
  upload.id = 'coverUpload';
  upload.className = 'sr-only';
  upload.accept = '.jpg,.jpeg,.png,.webp,.gif,.avif';
  label.htmlFor = upload.id;
  const picker = make('div',null,'cover-picker');
  const pick = iconButton(make('button'),'plus','Add or replace cover');
  pick.type = 'button';
  pick.onclick = () => upload.click();
  const removeFlag = make('input');
  removeFlag.type = 'hidden';
  removeFlag.name = 'removeCover';
  const trash = iconButton(make('button'),'trash','Remove cover');
  trash.type = 'button';
  let preview;
  const previewCover = src => {
    pick.querySelector('img')?.remove();
    trash.hidden = !src;
    if (src) {
      const img = make('img');
      img.src = src;
      img.alt = '';
      pick.prepend(img);
    }
  };
  upload.onchange = () => {
    if (!upload.files[0]) return;
    if (preview) URL.revokeObjectURL(preview);
    preview = URL.createObjectURL(upload.files[0]);
    removeFlag.value = '';
    previewCover(preview);
  };
  trash.onclick = () => {
    if (!confirm('Remove this cover? Save the work details to apply the change.')) return;
    upload.value = '';
    removeFlag.value = 'yes';
    previewCover(null);
  };
  $('details').addEventListener('close',() => { if (preview) URL.revokeObjectURL(preview); },{once:true});
  previewCover(work.cover);
  picker.append(pick,trash,upload,removeFlag);
  cover.append(label,picker);
  $('fields').append(cover);
  $('detailsDownload').hidden = !signedIn || !work.noOfflineCopy;
  $('detailsDownload').onclick = async () => {
    const button = $('detailsDownload');
    button.disabled = true;
    try {
      await changeCopies([work],'import');
      if (editing === work) button.hidden = true;
      refreshLibrary();
    } catch { notify('Could not create an offline copy.'); }
    finally { button.disabled = false; }
  };
  $('details').showModal();
  if (needsStats(work)) refreshStats(work).catch(() => {});
}
async function refreshStats(work) {
  const file = await transact(['files'],'readonly',tx => tx.objectStore('files').get(work.id));
  if (!file) return;
  let metadata;
  if (work.format === 'pdf') {
    const task = await loadPDF(file);
    try {
      const pdf = await task.promise;
      const chapters = await scanPDFChapters(pdf);
      metadata = await pdfStatistics(pdf,chapters);
    } finally { await task.destroy(); }
  } else metadata = await textMetadata(file,work.format,work.area);
  await storeStats(work,metadata);
  if (editing !== work || !$('details').open) return;
  for (const key of ['words','chapters']) {
    const field = $('fields').querySelector('[data-field="' + key + '"]');
    if (field) field.textContent = work[key] ?? '—';
  }
}
async function coverImage(file) {
  if (file.size > 20_000_000 || !/\.(?:jpe?g|png|webp|gif|avif)$/i.test(file.name)) throw Error('Choose a JPG, PNG, WebP, GIF or AVIF image of up to 20 MB.');
  const image = await createImageBitmap(file).catch(() => { throw Error('Could not open the cover image.'); });
  try {
    const scale = Math.min(1,900/Math.max(image.width,image.height));
    const canvas = make('canvas');
    canvas.width = Math.max(1,Math.round(image.width*scale));
    canvas.height = Math.max(1,Math.round(image.height*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/webp',.86);
  } finally { image.close(); }
}
$('cancel').onclick = () => $('details').close();
$('edit').onsubmit = async event => {
  event.preventDefault();
  const work = editing;
  const fields = new FormData($('edit'));
  const updated = {...work,title:fields.get('title').trim()};
  if (updated.title !== work.title) updated.titleEdited = true;
  if (work.area === 'books') updated.genre = fields.get('genre').trim();
  if (!updated.title) return notify('Enter a title.');
  const submit = $('edit').querySelector('button[type=submit]');
  submit.disabled = true;
  try {
    if (fields.get('cover')?.name) updated.cover = await coverImage(fields.get('cover'));
    else if (fields.get('removeCover') === 'yes') delete updated.cover;
    if (updated.title !== work.title || (updated.genre || '') !== (work.genre || '') || updated.cover !== work.cover) updated.editedAt = Date.now();
    await save(updated,['title','titleEdited','genre','cover','editedAt']);
    works = works.map(item => item.id === work.id ? updated : item);
    if (editing === work) $('details').close();
    if (!$('filters').hidden) renderFilters();
    render();
  } catch (error) { notify(error.message || 'Could not update work details.'); }
  finally { submit.disabled = false; }
};
$('remove').onclick = async () => {
  const work = editing;
  const hasCloudCopy = Boolean(work.cloudPath && !work.cloudRemoved);
  const warning = hasCloudCopy
    ? `Permanently delete “${work.title}” from Estante? This deletes the Cloud copy and any offline copy on this device. To remove only the offline copy, use Settings → Manage works → Local.`
    : `Permanently delete “${work.title}” from this device and remove it from your Estante library?`;
  if (!confirm(warning)) return;
  try {
    if (hasCloudCopy) await deleteCloudWork(await client(),owner,work.id,true);
    await transact(['works','files'],'readwrite',tx => {
      removeLocalRecord(tx.objectStore('works'),work);
      tx.objectStore('files').delete(work.id);

    });
    works = works.filter(item => item.id !== work.id);
    $('details').close();
    if (!$('filters').hidden) renderFilters();
    render();
  } catch { notify('Could not remove the work.'); }
};

const reading = $('reading');
let readerFont = localStorage.getItem('reader-font') === 'sans' ? 'sans' : 'serif';
let readerEmphasis = localStorage.getItem('reader-emphasis') === 'on';
function updateTypography() {
  const font = $('readerFont');
  const emphasis = $('readerEmphasis');
  $('readerSans').hidden = font.hidden = emphasis.hidden = active?.work.format === 'pdf';
  font.dataset.font = 'serif';
  font.setAttribute('aria-pressed',readerFont === 'serif');
  $('readerSans').setAttribute('aria-pressed',readerFont === 'sans');
  const label = 'Serif';
  font.setAttribute('aria-label',label);
  font.title = label;
  emphasis.setAttribute('aria-pressed',readerEmphasis);
}
function changeTypography(change) {
  if (!active || active.loading || active.pdf) return;
  const offset = fraction();
  change();
  updateTypography();
  paint(offset,active.work.textAnchor,active.work.textComplete);
  persist();
}
$('readerFont').onclick = () => changeTypography(() => {
  active.work.readerTypeface = readerFont = 'serif';

});
$('readerEmphasis').onclick = () => changeTypography(() => {
  readerEmphasis = !readerEmphasis;
  active.work.readerEmphasis = readerEmphasis;
});
function emphasizeWords(page) {
  const walker = document.createTreeWalker(page,NodeFilter.SHOW_TEXT,{
    acceptNode: node => node.parentElement?.closest('pre,code,kbd,samp,sup,svg')
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const source = node.textContent;
    const words = [...source.matchAll(/[\p{L}\p{M}]{2,}/gu)];
    if (!words.length) continue;
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const word of words) {
      const letters = word[0].match(/\p{L}\p{M}*/gu) || [];
      if (letters.length < 2) continue;
      const prefix = letters.slice(0,Math.min(4,Math.ceil(letters.length*.45))).join('');
      fragment.append(source.slice(cursor,word.index),make('b',prefix,'word-prefix'));
      cursor = word.index+prefix.length;
    }
    fragment.append(source.slice(cursor));
    node.replaceWith(fragment);
  }
}
let persistTimer;
let resizeTimer;
let pdfLibrary;
async function loadPDF(file) {
  pdfLibrary ||= import('./vendor/pdf.min.mjs');
  const library = await pdfLibrary;
  library.GlobalWorkerOptions.workerSrc ||= new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
  return library.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
}
async function pdfMetadata(file) {
  const task = await loadPDF(file);
  try {
    const pdf = await task.promise;
    const {info} = await pdf.getMetadata();
    return {title:info.Title?.trim(),author:info.Author?.trim()};
  } finally { await task.destroy(); }
}
const isPaged = () => active?.work.mode === 'horizontal';
const count = () => active.pdf ? active.pdf.numPages : active.chapters.length;
const fraction = () => active.pdf ? 0 : isPaged()
  ? active.leaf / Math.max(1, active.leaves - 1)
  : reading.scrollTop / Math.max(1, reading.scrollHeight - reading.clientHeight);
const clamp = (value,min,max) => Math.min(max, Math.max(min,value));

async function open(work) {
  if (active) return;
  const session = {work,index:work.index || 0,urls:[],loading:true};
  active = session;
  theme(work.readerSkin || (localStorage.getItem('defaultSkin') === 'on' ? localStorage.getItem('defaultSkin-value') || 'light' : localStorage.getItem('theme') || 'light'),false);
  readerFont = localStorage.getItem('reader-font') === 'sans' ? 'sans' : 'serif';
  if (localStorage.getItem('defaultTypeface') === 'on') readerFont = localStorage.getItem('defaultTypeface-value') || 'serif';
  readerFont = work.readerTypeface ?? readerFont;
  readerEmphasis = work.readerEmphasis ?? (localStorage.getItem('defaultEmphasis') === 'on' || localStorage.getItem('reader-emphasis') === 'on');
  work.mode ||= 'vertical';
  updateMode();
  updateTypography();
  $('mark').setAttribute('aria-pressed','false');
  setProgress($('readerProgress'),0);
  $('readingTitle').textContent = work.title;
  $('readingTitle').title = work.title;
  $('chapterTools').hidden = $('textChapterTools').hidden = true;
  $('chapterPosition').textContent = '';
  $('pagePosition').hidden = true;
  $('jump').replaceChildren();
  $('jumpLabel').textContent = '';
  $('jump').setAttribute('aria-label', work.format === 'pdf' ? 'PDF page' : 'Chapter');
  $('library').hidden = true;
  $('reader').hidden = false;
  $('goMark').disabled = !work.marker;
  document.body.classList.add('reading');
  const spinner = make('div',null,'reader-loading');
  spinner.setAttribute('role','status');
  spinner.setAttribute('aria-label','Loading work');
  reading.replaceChildren(spinner);
  try {
    const file = await transact(['files'],'readonly',tx => tx.objectStore('files').get(work.id))
      || (signedIn && navigator.onLine && work.cloudPath && await checked((await client()).storage.from('estante-works').download(work.cloudPath)));
    if (!file && work.noOfflineCopy) {
      if (active === session) { closeReader(); notify('Sign in and go online to open this work.'); }
      return;
    }
    if (!file) {
      works = await loadLibrary();
      if (active === session) {
        closeReader();
        notify('This file has been removed from Estante.');
      } else if (!active) render();
      return;
    }
    if (work.format === 'pdf') {
      session.pdfTask = await loadPDF(file);
      session.pdf = await session.pdfTask.promise;
      const first = await session.pdf.getPage(1);
      session.ratio = first.getViewport({scale:1}).height / first.getViewport({scale:1}).width;
    } else Object.assign(session,await readText(file,work.format,work.area));
    if (active !== session) {
      session.urls.forEach(url => URL.revokeObjectURL(url));
      await session.pdfTask?.destroy();
      return;
    }
    session.loading = false;
    let offset = work.fraction || 0;
    if (session.chapters) {
      let total = 0;
      let number = 0;
      for (const chapter of session.chapters) {
        chapter.startWords = total;
        total += chapter.words || 0;
        if (!chapter.extra) chapter.number = ++number;
      }
      session.totalWords = total;
      session.chapterCount = number;
      const first = Math.max(0,session.chapters.findIndex(chapter => !chapter.extra));
      const saved = work.chapterTitle
        ? session.chapters[session.index]?.title === work.chapterTitle ? session.index : session.chapters.findIndex(chapter => chapter.title === work.chapterTitle)
        : -1;
      if (saved >= 0) session.index = saved;
      else if (!work.opened) session.index = first;
      else if (work.format === 'docx') {
        const legacy = session.chapters.findIndex(chapter => !chapter.extra && chapter.legacyIndex === session.index);
        session.index = legacy < 0 ? first : legacy;
        if (first > 0 && session.index === first) offset = 0;
      }
      if (work.marker && !work.marker.chapterTitle && work.format === 'docx') {
        const index = session.chapters.findIndex(chapter => !chapter.extra && chapter.legacyIndex === work.marker.index);
        if (index >= 0) work.marker = {...work.marker,index,chapterTitle:session.chapters[index].title};
      }
      if (needsStats(work)) storeStats(work,session.metadata).catch(() => {});
    }
    session.index = clamp(session.index,0,count()-1);
    work.opened = Date.now();
    if (session.chapters && session.chapterCount > 1) {
      $('jump').replaceChildren(...session.chapters.map((chapter,i) => new Option(chapter.title,i)));
      $('textChapterTools').hidden = false;
    }
    const savedAnchor = session.chapters?.[session.index]?.title === work.chapterTitle ? work.textAnchor : undefined;
    paint(offset,savedAnchor,work.textComplete);
    persist();
    if (session.pdf) loadPDFChapters(session).catch(() => {});
  } catch {
    if (active === session) {
      closeReader();
      notify('Could not open this file.');
    }
  }
}

async function scanPDFChapters(pdf, current = () => true) {
  const chapters = [];
  async function visit(entries) {
    for (const item of entries) {
      if (!current()) return;
      try {
        const destination = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest;
        const reference = destination?.[0];
        const page = Number.isInteger(reference) ? reference : reference && await pdf.getPageIndex(reference);
        if (Number.isInteger(page) && page >= 0 && page < pdf.numPages && item.title?.trim()) {
          chapters.push({page,title:item.title.trim()});
        }
      } catch {}
      if (item.items?.length) await visit(item.items);
    }
  }
  await visit(await pdf.getOutline() || []);
  if (!chapters.length) {
    const detected = new Map();
    const tagged = [];
    for (let index = 0; index < pdf.numPages && current(); index++) {
      const page = await pdf.getPage(index+1);
      try {
        const tree = await page.getStructTree();
        const {items} = await page.getTextContent({includeMarkedContent: Boolean(tree)});
        const {headings, candidates} = pdfPageHeadings(items, tree);
        tagged.push(...headings.map(title => ({page:index,title})));
        for (const {number,title} of candidates) {
          if (!detected.has(number)) detected.set(number,{page:index,title});
        }
      } catch {
        // A page with inaccessible text does not prevent scanning later pages.
      }
    }
    if (tagged.length > 1 || (tagged.length && detected.size <= 1)) chapters.push(...tagged);
    else if (detected.size > 1) chapters.push(...detected.values());
  }
  return chapters.sort((a,b) => a.page-b.page);
}
async function pdfStatistics(pdf,chapters,current = () => true) {
  const story = chapters.filter(chapter => !extraTitle(chapter.title));
  if (!story.length) return {};
  const first = story[0].page;
  const end = chapters.find(chapter => chapter.page > story.at(-1).page && extraTitle(chapter.title))?.page ?? pdf.numPages;
  let words = 0;
  let found = false;
  let countText = false;
  for (let index = first; index <= Math.min(end,pdf.numPages-1) && current(); index++) {
    const page = await pdf.getPage(index+1);
    const {items} = await page.getTextContent();
    const starts = new Set(chapters.filter(chapter => chapter.page === index).map(chapter => normalize(chapter.title)));
    if (!countText && index > first && index < end && !starts.size && !found) countText = true;
    let line = '';
    function countLine() {
      const content = line.trim();
      line = '';
      if (starts.has(normalize(content))) { countText = !extraTitle(content); found = true; return; }
      if (extraTitle(content)) { countText = false; return; }
      if (countText && index < end && !/^\d+$/.test(content)) words += wordCount(content);
    }
    for (const item of items) {
      line += item.str || '';
      if (item.hasEOL) countLine();
    }
    countLine();
    if (index === first && !found) countText = true;
  }
  return {chapters:String(story.length),...(words ? {words:String(words)} : {})};
}
async function loadPDFChapters(session) {
  const current = () => active === session;
  const chapters = await scanPDFChapters(session.pdf,current);
  if (!current() || !chapters.length) return;
  session.pdfChapters = chapters;
  $('pdfChapters').replaceChildren(new Option('Choose a chapter',''),...chapters.map((chapter,index) => new Option(chapter.title,index)));
  $('chapterTools').hidden = false;
  updatePosition();
  if (!session.work.statsVersion) {
    const metadata = await pdfStatistics(session.pdf,chapters,current);
    if (current()) await storeStats(session.work,metadata);
  }
}

function pdfPageHeadings(items, tree) {
  const lines = [];
  const marked = new Map();
  const stack = [];
  let line = '';
  let size = 0;
  let y;
  function finishLine() {
    if (line.trim()) lines.push({title:line.trim(),size});
    line = '';
    size = 0;
  }
  for (const item of items) {
    if (!('str' in item)) {
      if (item.type === 'endMarkedContent') stack.pop();
      else stack.push(item.id);
      continue;
    }
    const baseline = item.transform[5];
    const height = Math.abs(item.height) || Math.hypot(item.transform[2],item.transform[3]);
    if (line.trim() && item.str.trim() && Math.abs(baseline-y) > Math.max(2,size*.4)) finishLine();
    if (item.str.trim()) {
      y = baseline;
      size = Math.max(size,height);
    }
    line += item.str;
    for (const id of stack) if (id) marked.set(id,(marked.get(id) || '') + item.str + (item.hasEOL ? ' ' : ''));
    if (item.hasEOL) finishLine();
  }
  finishLine();
  const headings = [];
  function collect(node) {
    if (node.role === 'H1') {
      function textOf(child) {
        return child.id ? marked.get(child.id) || '' : (child.children || []).map(textOf).join(' ');
      }
      const title = textOf(node).replace(/\s+/g,' ').trim();
      if (title) headings.push(title);
    } else for (const child of node.children || []) collect(child);
  }
  if (tree) collect(tree);
  const sizes = lines.filter(row => row.size > 0).map(row => row.size).sort((a,b) => a-b);
  const bodySize = sizes[Math.floor((sizes.length-1)/2)];
  const candidates = [];
  for (const row of lines) {
    const explicit = row.title.match(/^(?:chapter|cap[ií]tulo)\s+(\d+|[ivxlcdm]+)(?:\s*[:.\-–—]\s*.{1,120})?$/i);
    const numbered = row.title.match(/^(\d{1,4})\s*[:.\-–—]\s*\p{L}.{1,119}$/u);
    const enlarged = numbered && row.size >= bodySize * 1.12 && !/\.{3,}\s*\d+$/.test(row.title);
    if (explicit || enlarged) candidates.push({number:(explicit || numbered)[1].toLowerCase(),title:row.title});
  }
  return {headings,candidates};
}

const textBlockSelector = 'p,h1,h2,h3,h4,h5,h6,li,td,pre,figcaption,div,section,article,blockquote';
function indexText(page) {
  const entries = [];
  const walker = document.createTreeWalker(page,NodeFilter.SHOW_TEXT);
  let text = '';
  let previousBlock;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.length) continue;
    const block = node.parentElement.closest(textBlockSelector);
    if (entries.length && block !== previousBlock) text += '\n';
    entries.push({node,start:text.length});
    text += node.textContent;
    previousBlock = block;
  }
  const words = Array.from(text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’\-]*/gu),match => match.index);
  return {entries,words,range:document.createRange()};
}

function wordLocation(session,index) {
  const {entries,words} = session.textIndex;
  const offset = words[index];
  if (offset === undefined) return null;
  let low = 0;
  let high = entries.length-1;
  while (low < high) {
    const middle = Math.ceil((low+high)/2);
    if (entries[middle].start <= offset) low = middle;
    else high = middle-1;
  }
  const {node,start} = entries[low];
  return {node,offset:offset-start};
}

function wordBox(session,index) {
  const point = wordLocation(session,index);
  if (!point) return null;
  const {node,offset} = point;
  const {range} = session.textIndex;
  range.setStart(node,offset);
  range.setEnd(node,offset+1);
  return range.getBoundingClientRect();
}

function firstVisibleWord(session) {
  const length = session.textIndex?.words.length || 0;
  if (!length) return;
  const bounds = reading.getBoundingClientRect();
  const horizontal = isPaged();
  let low = 0;
  let high = length-1;
  while (low < high) {
    const middle = Math.floor((low+high)/2);
    const box = wordBox(session,middle);
    const before = horizontal ? box.right <= bounds.left+1 : box.bottom <= bounds.top+1;
    if (before) low = middle+1;
    else high = middle;
  }
  return low;
}

function captureTextAnchor(session) {
  session.textAnchor = firstVisibleWord(session);
  session.textComplete = isPaged()
    ? session.leaf === session.leaves-1
    : reading.scrollTop+reading.clientHeight >= reading.scrollHeight-2;
}

function leafForBox(session,box) {
  const width = Math.max(1,reading.clientWidth);
  return clamp(session.leaf+Math.floor((box.left-reading.getBoundingClientRect().left)/width),0,session.leaves-1);
}

function restoreTextAnchor(session,anchor,complete) {
  if (!Number.isInteger(anchor) || anchor < 0 || anchor >= session.textIndex.words.length) return false;
  const box = wordBox(session,anchor);
  if (isPaged()) turnLeaf(leafForBox(session,box),false);
  else {
    const bounds = reading.getBoundingClientRect();
    if (anchor !== 0 || box.top < bounds.top || box.bottom > bounds.bottom) reading.scrollTop += box.top-bounds.top-2;
  }
  session.textAnchor = anchor;
  session.textComplete = Boolean(complete);
  return true;
}

function paint(offset = 0,anchor,complete) {
  const session = active;
  session.observer?.disconnect();
  reading.className = session.pdf ? 'pdf' : isPaged() ? 'paged' : '';
  reading.replaceChildren();
  if (session.pdf) {
    const width = Math.max(120,reading.clientWidth - 28) * (session.work.scale || 1);
    const slots = Array.from({length:isPaged() ? 1 : count()},(_,i) => {
      const slot = make('div',null,'pdf-slot');
      slot.style.minHeight = Math.round(width * session.ratio + 24) + 'px';
      slot.dataset.index = isPaged() ? session.index : i;
      return slot;
    });
    reading.append(...slots);
    session.observer = new IntersectionObserver(entries => {
      for (const {isIntersecting,target} of entries) {
        if (!isIntersecting) {
          target.renderTask?.cancel();
          target.renderTask = null;
          target.replaceChildren();
          continue;
        }
        if (target.firstChild) continue;
        renderPDF(session,target,width).catch(error => {
          if (error.name !== 'RenderingCancelledException' && target.isConnected) target.replaceChildren(make('p','Page unavailable.'));
        });
      }
    },{root:reading,rootMargin:'250px'});
    slots.forEach(slot => session.observer.observe(slot));
    if (!isPaged()) reading.scrollTop = slots[session.index].offsetTop - reading.offsetTop;
    else reading.scrollTop = 0;
  } else {
    const page = make('article',null,'text-page');
    page.style.setProperty('--size', (session.work.scale || 20) + 'px');
    page.dataset.font = readerFont;
    page.append(session.chapters[session.index].body.cloneNode(true));
    const chapterTitle = session.chapters[session.index].title;
    const heading = [...page.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(node => node.textContent.trim() === chapterTitle &&
      (node.hasAttribute('data-chapter-title') || !node.closest('[data-non-story]')));
    heading?.classList.add('chapter-heading');
    if (readerEmphasis) emphasizeWords(page);
    reading.append(page);
    session.textIndex = indexText(page);
    session.textAnchor = undefined;
    session.textComplete = false;
    if (isPaged()) {
      const width = reading.clientWidth;
      page.style.setProperty('--page-margin', Math.max(18,Math.min(48,width*.06),(width-680)/2) + 'px');
      session.leaves = Math.max(1,Math.ceil(page.scrollWidth / Math.max(1,width)));
      turnLeaf(Math.round(clamp(offset,0,1) * (session.leaves-1)),false);
      for (const image of page.images || page.querySelectorAll('img')) {
        image.addEventListener('load', () => {
          if (active !== session || reading.firstChild !== page || !isPaged()) return;
          const position = fraction();
          session.leaves = Math.max(1,Math.ceil(page.scrollWidth / Math.max(1,width)));
          if (!restoreTextAnchor(session,session.textAnchor,session.textComplete)) turnLeaf(Math.round(position * (session.leaves-1)),false);
          updatePosition();
        }, {once:true});
      }
    } else reading.scrollTop = offset * (reading.scrollHeight - reading.clientHeight);
    if (!restoreTextAnchor(session,anchor,complete)) captureTextAnchor(session);
    session.layoutScrollTop = reading.scrollTop;
  }
  updatePosition();
}

function turnLeaf(index,track = true) {
  active.leaf = clamp(index,0,active.leaves-1);
  reading.firstElementChild.style.setProperty('--page-offset', (-active.leaf * reading.clientWidth) + 'px');
  reading.scrollLeft = 0;
  if (track) {
    captureTextAnchor(active);
    updatePosition();
  }
}

async function renderPDF(session,slot,width) {
  const sheet = make('div',null,'pdf-sheet');
  const canvas = make('canvas',null,'pdf-page');
  canvas.setAttribute('aria-label', `Page ${Number(slot.dataset.index)+1}`);
  sheet.append(canvas);
  slot.append(sheet);
  const page = await session.pdf.getPage(Number(slot.dataset.index)+1);
  if (!canvas.isConnected || active !== session) return;
  const scale = width / page.getViewport({scale:1}).width;
  const viewport = page.getViewport({scale});
  const density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.ceil(viewport.width*density);
  canvas.height = Math.ceil(viewport.height*density);
  canvas.style.width = viewport.width + 'px';
  canvas.style.height = viewport.height + 'px';
  slot.style.minHeight = Math.ceil(viewport.height+24) + 'px';
  slot.renderTask = page.render({canvasContext:canvas.getContext('2d'),viewport,transform:[density,0,0,density,0,0]});
  await slot.renderTask.promise;
  const annotations = await page.getAnnotations().catch(() => []);
  if (!sheet.isConnected || active !== session) return;
  for (const item of annotations) {
    if (item.subtype !== 'Link' || !item.dest || !item.rect) continue;
    const [x1,y1,x2,y2] = viewport.convertToViewportRectangle(item.rect);
    const button = make('button',null,'pdf-reference');
    button.setAttribute('aria-label','Open internal reference');
    button.title = 'Open internal reference';
    Object.assign(button.style,{left:Math.min(x1,x2)+'px',top:Math.min(y1,y2)+'px',width:Math.abs(x1-x2)+'px',height:Math.abs(y1-y2)+'px'});
    button.onclick = () => openPDFReference(session,item.dest);
    sheet.append(button);
  }
}

function showReference(title, content, jump) {
  $('referenceTitle').textContent = title;
  $('referenceBody').replaceChildren(content);
  $('referenceActions').hidden = !jump;
  $('referenceGo').onclick = jump ? () => { $('reference').close(); jump(); } : null;
  if (!$('reference').open) $('reference').showModal();
}
const reference = $('reference');
reading.addEventListener('click',event => {
  const link = event.target.closest('a[data-note],a[data-end-note-link]');
  if (!link) return;
  event.preventDefault();
  const endNote = link.dataset.endNoteLink;
  let note;
  if (endNote && /^endnotes\d*$/.test(endNote)) {
    const selector = '[data-end-note="' + endNote + '"]';
    note = active?.chapters?.[active.index]?.body.querySelector(selector)
      || active?.chapters?.map(chapter => chapter.body.querySelector(selector)).find(Boolean);
  } else note = active?.notes?.get(link.dataset.note);
  const title = link.textContent.trim() || (endNote ? 'End notes' : 'Note');
  showReference(title,note?.cloneNode(true) || make('p','This reference could not be found in the document.'));
});

async function openPDFReference(session, destination) {
  try {
    const dest = typeof destination === 'string' ? await session.pdf.getDestination(destination) : destination;
    if (!dest) throw Error();
    const index = Number.isInteger(dest[0]) ? dest[0] : await session.pdf.getPageIndex(dest[0]);
    const page = await session.pdf.getPage(index+1);
    const {items} = await page.getTextContent();
    if (active !== session) return;
    const top = dest[1]?.name === 'XYZ' ? dest[3] : dest[1]?.name?.startsWith('FitH') || dest[1]?.name === 'FitBH' ? dest[2] : null;
    const lines = [];
    for (const item of items) {
      if (!item.str?.trim()) continue;
      const y = item.transform[5];
      const last = lines.at(-1);
      if (last && Math.abs(last.y-y) < 2) last.text += item.str;
      else lines.push({y,text:item.str});
    }
    let start = 0;
    if (Number.isFinite(top) && lines.length) {
      const found = lines.findIndex(line => line.y <= top + 2);
      if (found >= 0) start = found;
    }
    const excerpt = lines.slice(start,start+6).map(line => line.text.trim()).join(' ').slice(0,650);
    showReference(`Page ${index+1}`,make('p',excerpt || 'There is no selectable text at this destination.'),() => go(index));
  } catch {
    if (active === session) showReference('Destination unavailable',make('p','Could not open this destination.'));
  }
}

function updatePosition() {
  const session = active;
  if (!session || session.loading) return;
  const {index,pdf,work} = session;
  $('jump').value = index;
  showSelected('jump','jumpLabel');
  if (session.pdfChapters) {
    const current = session.pdfChapters.findLastIndex(chapter => chapter.page <= index);
    $('pdfChapters').value = current < 0 ? '' : current;
    showSelected('pdfChapters','pdfChapterLabel');
  }
  const room = !pdf && isPaged();
  const chapter = session.chapters?.[index];
  const label = chapter?.number && session.chapterCount > 1 ? `CH ${chapter.number} / ${session.chapterCount}` : chapter?.extra ? 'Extra' : '';
  $('chapterPosition').textContent = label && room ? label + ' | ' : label;
  $('pagePosition').hidden = !pdf && !room;
  const pageInput = $('pageNumber');
  const page = pdf ? index+1 : (session.leaf || 0)+1;
  const pages = pdf ? count() : session.leaves || 1;
  if (document.activeElement !== pageInput) pageInput.value = page;
  pageInput.size = String(pages).length;
  $('pageTotal').textContent = '/' + pages;
  $('prev').disabled = index === 0 && (!room || session.leaf === 0);
  $('next').disabled = index === count()-1 && (!room || session.leaf >= session.leaves-1);
  work.index = index;
  work.chapterTitle = chapter?.title;
  work.resumePosition = pdf ? 'P ' + (index+1) : [chapter?.number ? 'CH ' + chapter.number : chapter?.title,room ? 'P ' + (session.leaf+1) : ''].filter(Boolean).join('   ');
  work.fraction = fraction();
  work.textAnchor = session.textAnchor;
  work.textComplete = session.textComplete;
  const visible = Number.isInteger(session.textAnchor)
    ? session.textComplete ? 1 : session.textAnchor/Math.max(1,session.textIndex.words.length)
    : room ? (session.leaf+1)/session.leaves : (reading.scrollTop+reading.clientHeight)/Math.max(1,reading.scrollHeight);
  const progress = pdf ? (index+1)/count() : session.totalWords
    ? (chapter.startWords + chapter.words*clamp(visible,0,1))/session.totalWords
    : (index+clamp(visible,0,1))/count();
  work.progress = 100 * clamp(progress,0,1);
  setProgress($('readerProgress'),work.progress);
  const marked = onMarker(session);
  $('mark').setAttribute('aria-pressed',marked);
  const markLabel = marked ? 'Remove bookmark from this page' : 'Bookmark position';
  bookmark.title = markLabel + ' · Hold or press Shift+Enter to go to bookmark';
  bookmark.setAttribute('aria-label',markLabel);
}
function showSelected(select,label) {
  const text = $(select).selectedOptions[0]?.textContent || '';
  $(label).textContent = text;
  $(select).title = text;
}
function persist() {
  if (!active || active.loading) return;
  const work = {...active.work};
  save(work,['opened','index','chapterTitle','fraction','textAnchor','textComplete','progress','mode','scale','marker','readerSkin','readerTypeface','readerEmphasis','resumePosition']).catch(() => notify('Could not save reading progress.'));
}
reading.onscroll = () => {
  if (!active || active.loading) return;
  if (active.pdf && !isPaged()) {
    const slots = reading.children;
    const target = reading.scrollTop + Math.min(reading.clientHeight / 3,120);
    let low = 0;
    let high = slots.length-1;
    while (low < high) {
      const mid = Math.ceil((low+high)/2);
      if (slots[mid].offsetTop-reading.offsetTop <= target) low = mid;
      else high = mid-1;
    }
    active.index = low;
  }
  if (!active.pdf && !isPaged() && Math.abs(reading.scrollTop-active.layoutScrollTop) > 1) {
    captureTextAnchor(active);
    active.layoutScrollTop = reading.scrollTop;
  }
  updatePosition();
  clearTimeout(persistTimer);
  persistTimer = setTimeout(persist,200);
};
function go(index,offset = 0,anchor,complete) {
  if (!active || active.loading) return;
  active.index = clamp(index,0,count()-1);
  if (active.pdf && !isPaged()) {
    reading.scrollTop = reading.children[active.index].offsetTop-reading.offsetTop;
    updatePosition();
  } else paint(offset,anchor,complete);
  persist();
}
function step(direction) {
  if (!active || active.loading) return;
  if (!active.pdf && isPaged()) {
    const next = active.leaf+direction;
    if (next >= 0 && next < active.leaves) {
      turnLeaf(next);
      persist();
      return;
    }
  }
  if (active.index+direction < 0 || active.index+direction >= count()) return;
  go(active.index+direction,direction < 0 && isPaged() ? 1 : 0);
}
const pageNumber = $('pageNumber');
function commitPageNumber() {
  if (!active || active.loading || $('pagePosition').hidden) return;
  const current = active.pdf ? active.index+1 : active.leaf+1;
  const value = /^\d+$/.test(pageNumber.value.trim()) ? Number(pageNumber.value) : current;
  const target = clamp(value,1,active.pdf ? count() : active.leaves);
  if (target !== current) {
    if (active.pdf) go(target-1);
    else { turnLeaf(target-1); persist(); }
  }
  pageNumber.value = target;
}
pageNumber.addEventListener('focus',() => pageNumber.select());
pageNumber.addEventListener('change',commitPageNumber);
pageNumber.addEventListener('keydown',event => {
  if (event.key === 'Enter') { event.preventDefault(); commitPageNumber(); pageNumber.blur(); }
  if (event.key === 'Escape') {
    pageNumber.value = active?.pdf ? active.index+1 : (active?.leaf || 0)+1;
    event.stopPropagation();
    pageNumber.blur();
  }
});
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('jump').onchange = () => go(Number($('jump').value));
$('pdfChapters').onchange = () => {
  const chapter = $('pdfChapters').value === '' ? null : active?.pdfChapters?.[Number($('pdfChapters').value)];
  if (chapter) go(chapter.page);
};
let touchStart;
reading.addEventListener('touchstart',event => {
  touchStart = event.touches.length === 1 ? event.touches[0] : null;
},{passive:true});
reading.addEventListener('touchend',event => {
  const start = touchStart;
  touchStart = null;
  if (!isPaged() || !start || (active.pdf && reading.scrollWidth > reading.clientWidth+2)) return;
  const end = event.changedTouches[0];
  const x = end.clientX-start.clientX;
  if (Math.abs(x) > 48 && Math.abs(x) > 1.5*Math.abs(end.clientY-start.clientY)) step(x < 0 ? 1 : -1);
},{passive:true});
reading.onkeydown = event => {
  if (!isPaged() || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  step(event.key === 'ArrowLeft' ? -1 : 1);
};
function updateMode() {
  for (const mode of ['vertical','horizontal']) $(mode).setAttribute('aria-pressed',active?.work.mode === mode);
}
function changeMode(mode) {
  if (!active || active.loading) return;
  if (active.work.mode === mode) return;
  const offset = fraction();
  active.work.mode = mode;
  updateMode();
  paint(offset,active.work.textAnchor,active.work.textComplete);
  persist();
}
for (const [id,delta] of [['smaller',-1],['larger',1]]) $(id).onclick = () => {
  if (!active || active.loading) return;
  const offset = fraction();
  const work = active.work;
  work.scale = active.pdf ? clamp((work.scale || 1)+delta*.15,.4,2.5) : clamp((work.scale || 20)+delta*2,12,36);
  paint(offset,work.textAnchor,work.textComplete);
  persist();
};
function markerIndex(session,marker) {
  if (session.chapters?.[marker.index]?.title === marker.chapterTitle) return marker.index;
  const index = marker.chapterTitle ? session.chapters?.findIndex(chapter => chapter.title === marker.chapterTitle) : -1;
  return index >= 0 ? index : marker.index;
}
function onMarker(session) {
  const marker = session.work.marker;
  if (!marker || session.index !== markerIndex(session,marker)) return false;
  if (session.pdf) return true;
  const box = wordBox(session,marker.textAnchor);
  if (box) {
    if (isPaged()) return session.leaf === leafForBox(session,box);
    const bounds = reading.getBoundingClientRect();
    return box.bottom > bounds.top && box.top < bounds.bottom;
  }
  if (isPaged()) return session.leaf === Math.round(marker.fraction*(session.leaves-1));
  const span = Math.max(0,reading.scrollHeight-reading.clientHeight);
  return Math.floor(reading.scrollTop/Math.max(1,reading.clientHeight)) ===
    Math.floor(marker.fraction*span/Math.max(1,reading.clientHeight));
}
const bookmark = $('mark');
let bookmarkTimer;
let bookmarkHeld = false;
const cancelBookmarkTimer = () => clearTimeout(bookmarkTimer);
bookmark.onpointerdown = event => {
  if (event.button !== 0) return;
  cancelBookmarkTimer();
  bookmarkHeld = false;
  bookmarkTimer = setTimeout(() => {
    bookmarkHeld = true;
    if (active?.work.marker) $('goMark').click();
  },500);
};
for (const event of ['pointerup','pointercancel','pointerleave']) bookmark.addEventListener(event,cancelBookmarkTimer);
bookmark.oncontextmenu = event => {
  if (event.pointerType === 'touch' || event.pointerType === 'pen') event.preventDefault();
};
bookmark.onkeydown = event => {
  if (event.key === 'Enter' && event.shiftKey && active?.work.marker) {
    event.preventDefault();
    $('goMark').click();
  }
};
bookmark.onclick = event => {
  if (bookmarkHeld && event.detail !== 0) { bookmarkHeld = false; return; }
  if (!active || active.loading) return;
  active.work.marker = onMarker(active) ? undefined : {
    index:active.index,fraction:fraction(),chapterTitle:active.chapters?.[active.index]?.title,
    textAnchor:active.textAnchor,textComplete:active.textComplete
  };
  $('goMark').disabled = !active.work.marker;
  updatePosition();
  persist();
};
$('goMark').onclick = () => {
  const marker = active?.work.marker;
  if (marker) go(markerIndex(active,marker),marker.fraction,marker.textAnchor,marker.textComplete);
};
iconButton($('findSubmit'),'search','Search');
iconButton($('findClose'),'close','Close search');
const findDialog = $('findText');
let findRun = 0;
let findSession;
function openFind() {
  if (!active || active.loading || findDialog.open || $('reference').open) return;
  if (findSession !== active) {
    findSession = active;
    $('findQuery').value = '';
    $('findStatus').textContent = '';
    $('findResults').replaceChildren();
  }
  findDialog.showModal();
  $('findQuery').select();
}
$('readerSearch').onclick = openFind;
window.addEventListener('keydown',event => {
  if (!active || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'f') return;
  event.preventDefault();
  if (findDialog.open) $('findQuery').select();
  else openFind();
});
findDialog.addEventListener('close',() => { findRun++; });
const searchBlocks = root => [...root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,td,pre,figcaption,div,section,article,blockquote')].filter(block =>
  !block.querySelector('h1,h2,h3,h4,h5,h6,p,li,td,pre,figcaption,div,section,article,blockquote'));
function passageGlow(boxes) {
  $('reader').querySelector('.passage-glow')?.remove();
  const viewport = reading.getBoundingClientRect();
  const glow = make('div',null,'passage-glow');
  glow.setAttribute('aria-hidden','true');
  for (const rect of boxes) {
    const left = Math.max(viewport.left,rect.left), right = Math.min(viewport.right,rect.right);
    const top = Math.max(viewport.top,rect.top), bottom = Math.min(viewport.bottom,rect.bottom);
    if (right <= left || bottom <= top) continue;
    const spot = make('span');
    Object.assign(spot.style,{left:left+'px',top:top+'px',width:(right-left)+'px',height:(bottom-top)+'px'});
    glow.append(spot);
  }
  $('reader').append(glow);
  setTimeout(() => glow.remove(),2400);
}
async function highlightPDF(session,index,offset,length) {
  const page = await session.pdf.getPage(index+1);
  const {items} = await page.getTextContent();
  if (active !== session || active.index !== index) return;
  const slot = reading.querySelector('.pdf-slot[data-index="' + index + '"]');
  if (!slot) return;
  const width = Math.max(120,reading.clientWidth - 28) * (session.work.scale || 1);
  const viewport = page.getViewport({scale:width / page.getViewport({scale:1}).width});
  const sheet = slot.querySelector('.pdf-sheet');
  const frame = sheet || slot;
  const origin = () => {
    const rect = frame.getBoundingClientRect();
    return {left:rect.left + (rect.width - viewport.width)/2,top:rect.top + (sheet ? 0 : 12)};
  };
  const boxes = [];
  let cursor = 0;
  for (const item of items) {
    const text = item.str || '';
    const start = Math.max(0,offset-cursor);
    const end = Math.min(text.length,offset+length-cursor);
    if (end > start && item.transform) {
      const [a,b,,,x,y] = item.transform;
      const norm = Math.hypot(a,b) || 1;
      const dx = a/norm, dy = b/norm;
      const height = item.height || norm;
      const point = (fraction,above) => viewport.convertToViewportPoint(
        x + dx*item.width*fraction - dy*above,y + dy*item.width*fraction + dx*above);
      const corners = [point(start/text.length,0),point(end/text.length,0),
        point(start/text.length,height),point(end/text.length,height)];
      boxes.push({left:Math.min(...corners.map(p=>p[0])),right:Math.max(...corners.map(p=>p[0])),
        top:Math.min(...corners.map(p=>p[1])),bottom:Math.max(...corners.map(p=>p[1]))});
    }
    cursor += text.length + Number(!!item.hasEOL);
    if (cursor >= offset+length) break;
  }
  if (!boxes.length) return;
  reading.scrollTop += origin().top + boxes[0].top - reading.getBoundingClientRect().top - 24;
  const {left,top} = origin();
  passageGlow(boxes.map(box => ({left:left+box.left,right:left+box.right,top:top+box.top,bottom:top+box.bottom})));
}
function jumpToMatch(index,blockIndex,offset,length) {
  go(index);
  if (active.pdf) { highlightPDF(active,index,offset,length).catch(() => {}); return; }
  const article = reading.firstElementChild;
  const block = searchBlocks(article)[blockIndex] || article;
  const walker = document.createTreeWalker(block,NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node && offset >= node.length) { offset -= node.length; node = walker.nextNode(); }
  let box = block.getBoundingClientRect();
  const range = document.createRange();
  if (node) {
    range.setStart(node,offset);
    let end = offset + length;
    while (node && end > node.length) {
      const next = walker.nextNode();
      if (!next) { end = node.length; break; }
      end -= node.length;
      node = next;
    }
    range.setEnd(node,end);
    box = range.getClientRects()[0] || box;
  }
  const bounds = reading.getBoundingClientRect();
  if (isPaged()) {
    const relative = box.left-bounds.left;
    turnLeaf(Math.floor(Math.max(0,relative)/Math.max(1,reading.clientWidth)));
  } else {
    reading.scrollTop += box.top-bounds.top-18;
    captureTextAnchor(active);
    active.layoutScrollTop = reading.scrollTop;
  }
  updatePosition();
  persist();
  if (!range.collapsed) passageGlow(range.getClientRects());
}
$('findForm').onsubmit = async event => {
  event.preventDefault();
  const session = active;
  const query = $('findQuery').value.trim();
  if (!session || !query) return;
  const run = ++findRun;
  const output = $('findResults');
  const status = $('findStatus');
  output.replaceChildren();
  status.textContent = 'Searching…';
  const needle = normalize(query);
  if (!needle) { status.textContent = 'Enter a word or phrase.'; return; }
  const current = () => run === findRun && active === session && findDialog.open;
  const limit = 60;
  function add(text,index,block,label) {
    const normalized = normalize(text);
    let start = 0;
    while (output.children.length < limit) {
      const at = normalized.indexOf(needle,start);
      if (at < 0) break;
      const result = make('li');
      const excerpt = make('p');
      const before = Math.max(0,at-56);
      const after = Math.min(text.length,at+query.length+80);
      excerpt.append((before ? '…' : '')+text.slice(before,at),make('mark',text.slice(at,at+query.length)),text.slice(at+query.length,after)+(after < text.length ? '…' : ''));
      const jump = make('button','Go to passage');
      jump.onclick = () => { findDialog.close(); jumpToMatch(index,block,at,query.length); };
      result.append(make('strong',label),excerpt,jump);
      output.append(result);
      start = at+needle.length;
    }
  }
  try {
    for (let index = 0; index < count() && current() && output.children.length < limit; index++) {
      if (session.pdf) {
        const page = await session.pdf.getPage(index+1);
        const {items} = await page.getTextContent();
        if (!current()) return;
        add(items.map(item => (item.str || '')+(item.hasEOL ? ' ' : '')).join(''),index,-1,`Page ${index+1}`);
      } else {
        const chapter = session.chapters[index];
        const blocks = searchBlocks(chapter.body);
        (blocks.length ? blocks : [chapter.body]).forEach((block,i) => add(block.textContent,index,i,chapter.title));
        if (index % 12 === 11) await new Promise(resolve => setTimeout(resolve,0));
      }
    }
    if (!current()) return;
    const total = output.children.length;
    status.textContent = total === limit ? 'Showing the first 60 results.' : total ? `${total} result(s).` : 'No matches in searchable text.';
  } catch {
    if (current()) status.textContent = 'Could not finish searching.';
  }
};
function closeReader() {
  if (!active) return;
  if ($('reference').open) $('reference').close();
  if (findDialog.open) findDialog.close();
  toggleCustomize(false);
  clearTimeout(persistTimer);
  persist();
  active.observer?.disconnect();
  active.pdfTask?.destroy().catch(() => {});
  active.urls.forEach(url => URL.revokeObjectURL(url));
  active = null;
  scheduleSync();
  reading.replaceChildren();
  $('reader').querySelector('.passage-glow')?.remove();
  $('reader').hidden = true;
  $('library').hidden = false;
  document.body.classList.remove('reading');
  theme(localStorage.getItem('theme') || 'light',false);
  render();
}
$('back').onclick = closeReader;
window.addEventListener('pagehide',persist);
window.addEventListener('resize',() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!active || active.loading) return;
    const {fraction,textAnchor,textComplete} = active.work;
    paint(fraction || 0,textAnchor,textComplete);
    persist();
  },150);
});

try {
  if (signedIn) await includeGuestWorks();
  works = await loadLibrary();
} catch { notify('Library storage is unavailable.'); }
pickArea(area);
async function recoverCharacters() {
  for (const work of works.filter(item => item.area === 'fics' && !item.characterMetadata && ['html','epub'].includes(item.format))) {
    try {
      const file = await transact(['files'],'readonly',tx => tx.objectStore('files').get(work.id));
      if (!file) continue;
      const {metadata} = await readText(file,work.format,'fics',false);
      const update = {id:work.id,characters:metadata.characters || work.characters,characterMetadata:true};
      await save(update,['characters','characterMetadata']);
      const current = works.find(item => item.id === work.id);
      if (!current) continue;
      Object.assign(current,update);
      if (editing?.id === work.id && $('details').open) {
        const field = $('fields').querySelector('[data-field=characters]');
        if (field && current.characters) {
          field.replaceWith(metadataChips(values(current,'characters')));
        }
      }
    } catch {}
  }
  if (area === 'fics') {
    render();
    if (!$('filters').hidden) renderFilters();
  }
}
recoverCharacters();
const account = $('account');
for (const id of ['account','settings','formatsGuide','findText']) {
  const dialog = $(id);
  const content = make('div',null,'overlay-scroll');
  content.append(...dialog.childNodes);
  dialog.append(content);
}
for (const dialog of document.querySelectorAll('dialog')) {
  let onBackdrop = false;
  const outside = event => {
    const rect = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < rect.left || event.clientX >= rect.right
      || event.clientY < rect.top || event.clientY >= rect.bottom);
  };
  dialog.addEventListener('pointerdown',event => { onBackdrop = outside(event); });
  dialog.addEventListener('click',event => { if (onBackdrop && outside(event) && !(dialog === account && (recovering || $('accountSubmit').disabled))) dialog.close(); });
}
const customize = $('customize');
const readerCustom = $('readerCustom');
icons.palette = '<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.4-3.4 1.5 1.5 0 0 1 1.1-2.6H18a3 3 0 0 0 3-3c0-5-4-9-9-9Z"/><circle cx="7" cy="11" r=".8"/><circle cx="10" cy="7" r=".8"/><circle cx="15" cy="7" r=".8"/><circle cx="18" cy="10" r=".8"/>';
iconButton(customize,'palette','Customize reading');
function toggleCustomize(open) {
  readerCustom.hidden = !open;
  customize.setAttribute('aria-expanded',open);
  if (open) {
    for (const button of $('readerSkins').children) {
      button.setAttribute('aria-pressed',button.dataset.value === document.documentElement.dataset.theme);
    }
  }
}
customize.onclick = () => toggleCustomize(readerCustom.hidden);
document.addEventListener('click',event => {
  if (!readerCustom.hidden && !readerCustom.contains(event.target) && !customize.contains(event.target)) toggleCustomize(false);
});
document.addEventListener('keydown',event => {
  if (event.key === 'Escape' && !readerCustom.hidden) { toggleCustomize(false); customize.focus(); }
});
for (const [value,label] of Object.entries(themeNames)) {
  const button = make('button',null,'icon-button');
  button.dataset.value = value;
  button.setAttribute('aria-label',label);
  button.title = label;
  button.append(themeIcon(value));
  button.onclick = () => {
    if (!active) return;
    active.work.readerSkin = value;
    theme(value,false);
    toggleCustomize(true);
    persist();
  };
  $('readerSkins').append(button);
}
$('readerSans').onclick = () => changeTypography(() => { active.work.readerTypeface = readerFont = 'sans'; });
const profile = $('profile');
const profileMenu = $('profileMenu');
const accountPassword = $('accountPassword');
function showAccountMessage(title,message) {
  $('accountMessageTitle').textContent = title;
  $('accountMessageBody').textContent = message;
  $('accountMessage').showModal();
}
let accountMode = 'login';
function showAccount(mode) {
  if ($('accountSubmit').getAttribute('aria-busy') === 'true') return;
  accountMode = mode;
  const recovery = mode === 'recover';
  const reset = mode === 'reset';
  const signingIn = mode === 'login';
  const title = {login:'Sign in',register:'Create account',recover:'Reset password',reset:'Choose a new password'}[mode];
  $('accountTitle').textContent = title;
  $('accountSubmit').textContent = recovery ? 'Send recovery email' : reset ? 'Save new password' : title;
  $('accountSubmit').disabled = false;
  $('accountStatus').textContent = recovery ? 'Enter the email you registered with. Estante will send a link to reset your password.' : '';
  account.querySelector('.account-logo').src = $('brandLogo').getAttribute('src');
  $('emailField').hidden = $('accountEmail').disabled = reset;
  $('passwordField').hidden = accountPassword.disabled = recovery;
  accountPassword.value = '';
  accountPassword.autocomplete = signingIn ? 'current-password' : 'new-password';
  setPasswordVisibility(false);
  $('forgotPassword').hidden = !signingIn;
  $('switchAccount').textContent = signingIn ? 'Create account' : 'Back to sign in';
  $('switchAccount').hidden = $('guest').hidden = reset;
  if (!account.open) account.showModal();
}
icons.profile = '<circle cx="12" cy="7" r="3.5"/><path d="M5 21v-1a7 7 0 0 1 14 0v1z"/>';
icons.eye = '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>';
icons.eyeOff = icons.eye + '<path d="m3 3 18 18"/>';
iconButton(profile,'profile','Profile');
for (const button of document.querySelectorAll('.close-settings')) iconButton(button,'close',button.getAttribute('aria-label'));
for (const [id,name] of [['openSettings','settings'],['openAccount','profile'],['manageWorks','shelf'],['importGuide','info']]) $(id).prepend(icon(name));
function setPasswordVisibility(visible) {
  accountPassword.type = visible ? 'text' : 'password';
  const button = iconButton($('togglePassword'),visible ? 'eyeOff' : 'eye',visible ? 'Hide password' : 'Show password');
  button.setAttribute('aria-pressed',visible);
}
$('togglePassword').onclick = () => setPasswordVisibility(accountPassword.type === 'password');
function toggleProfile(open) {
  profileMenu.hidden = !open;
  profile.setAttribute('aria-expanded',open);
}
profile.onclick = () => toggleProfile(profileMenu.hidden);
document.addEventListener('click',event => {
  if (!profileMenu.hidden && !profileMenu.contains(event.target) && !profile.contains(event.target)) toggleProfile(false);
});
document.addEventListener('keydown',event => {
  if (event.key === 'Escape' && !profileMenu.hidden) {
    toggleProfile(false);
    profile.focus();
  }
});
$('openAccount').onclick = async () => {
  toggleProfile(false);
  if (!signedIn) return showAccount('login');
  if (!confirm('Sign out of Estante on this device?')) return;
  try {
    await checked((await client()).auth.signOut({scope:'local'}));
    sessionStorage.removeItem('estante-recovery');
    localStorage.removeItem('estante-account');
    location.replace(location.pathname);
  } catch (error) { notify(error.message); }
};
function updateAccountUI() {
  $('openAccount').lastChild.textContent = signedIn ? 'Sign out' : 'Sign in';
  $('manualSync').hidden = $('copyGuestWorks').hidden = !signedIn;
  $('autoSync').disabled = !signedIn;
  $('profile').classList.toggle('account-connected',signedIn);
  $('storageFooter').textContent = signedIn ? 'Files saved on this device and in Cloud' : 'Files saved on this device';
}
$('manualSync').prepend(icon('sync'));
$('manualSync').onclick = () => { toggleProfile(false); syncLibrary(true); };
$('forgotPassword').onclick = () => showAccount('recover');
$('switchAccount').onclick = () => showAccount(accountMode === 'login' ? 'register' : 'login');
$('accountForm').onsubmit = async event => {
  event.preventDefault();
  const email = $('accountEmail').value.trim();
  const button = $('accountSubmit');
  if (button.disabled) return;
  const label = button.textContent;
  button.disabled = true;
  button.setAttribute('aria-busy','true');
  button.setAttribute('aria-label',label);
  button.replaceChildren(make('span',null,'reader-loading account-spinner'));
  try {
    api = await client();
    if (accountMode === 'recover') {
      await checked(api.auth.resetPasswordForEmail(email,{redirectTo:recoveryRedirect}));
      showAccountMessage('Recovery requested','If an account exists for that address, check your inbox for a reset link.');
      return;
    }
    const password = accountPassword.value;
    if (accountMode === 'reset') {
      if (!recovering) throw Error('This recovery link is no longer valid. Contact support for a new link.');
      await checked(api.auth.updateUser({password}));
      sessionStorage.removeItem('estante-recovery');
      recovering = false;
      account.close();
      history.replaceState(null,'',location.pathname);
      notify('Password updated.');
      scheduleSync();
      return;
    }
    const response = accountMode === 'register'
      ? await api.auth.signUp({email,password,options:{emailRedirectTo:signupRedirect}})
      : await api.auth.signInWithPassword({email,password});
    if (accountMode === 'register' && (
      ['user_already_exists','email_exists'].includes(response.error?.code)
      || (Array.isArray(response.data?.user?.identities) && response.data.user.identities.length === 0)
    )) {
      showAccountMessage('Account already exists','Sign in with this email or request a password reset.');
      return;
    }
    const data = await checked(response);
    if (!data.session) {
      showAccountMessage('Confirmation sent','Verify your email to finish creating your account.');
      return;
    }
    localStorage.setItem('estante-account',data.session.user.id);
    location.replace(location.pathname);
  } catch (error) { $('accountStatus').textContent = error.message || 'Could not complete this request.'; }
  finally {
    button.textContent = label;
    button.removeAttribute('aria-busy');
    button.removeAttribute('aria-label');
    button.disabled = false;
  }
};
$('guest').onclick = () => { if (!$('accountSubmit').disabled) account.close(); }
account.addEventListener('cancel',event => { if (recovering || $('accountSubmit').disabled) event.preventDefault(); });
account.addEventListener('close',() => {
  $('accountForm').reset();
  localStorage.setItem('guest-selected','true');
});
$('openSettings').onclick = () => {
  toggleProfile(false);
  const settings = $('settings');
  const content = settings.querySelector('.overlay-scroll');
  const choices = [$('skinChoices'),$('typefaceChoices')].filter(group => !group.hidden);
  for (const group of choices) group.hidden = true;
  content.style.removeProperty('height');
  settings.showModal();
  content.style.height = content.offsetHeight + 'px';
  for (const group of choices) group.hidden = false;
};
$('importGuide').onclick = () => $('formatsGuide').showModal();
let storageView = 'local';
let storageBusy = false;
const manageSearch = $('manageSearch');

$('manageSearchForm').onsubmit = event => {
  event.preventDefault();
  if (!storageBusy) renderManagedWorks();
};
manageSearch.oninput = () => { if (!storageBusy) renderManagedWorks(); };
$('manageWorks').onclick = () => {
  storageView = 'local';
  renderManagedWorks();
  $('manageLibrary').showModal();
};
for (const pane of ['local','cloud']) {
  $(pane + 'Works').onclick = () => { storageView = pane; renderManagedWorks(); };
}
iconButton($('detailsDownload'),'downloadCloud','Create offline copy');
iconButton($('importOffline'),'downloadCloud','Download selected works');
iconButton($('uploadOffline'),'uploadCloud','Upload selected guest works to Cloud');
function renderManagedWorks() {
  const cloud = storageView === 'cloud' && signedIn;
  $('storageTabs').hidden = !signedIn;
  $('localWorks').setAttribute('aria-pressed',!cloud);
  $('cloudWorks').setAttribute('aria-pressed',cloud);
  $('manageHint').textContent = cloud ? 'Works saved in the cloud' : 'Works locally saved';
  $('storageNote').textContent = cloud ? 'Import works to read them offline.' : signedIn
    ? 'Removed copies stay in Cloud and can be imported again.' : 'Removing a work deletes it from this device.';
  const query = normalize(manageSearch.value.trim());
  const visible = works.filter(work => (cloud ? Boolean(work.cloudPath && !work.cloudRemoved) : !work.noOfflineCopy)
    && (query.startsWith('/') ? work.format.startsWith(query.slice(1)) : normalize(work.title).includes(query)));
  $('managedWorks').replaceChildren(...visible.map(work => {
    const row = make('li');
    const label = make('label');
    label.className = 'managed-work';
    const check = make('input');
    check.type = 'checkbox';
    check.value = work.id;
    const format = make('span',work.format.toUpperCase(),'managed-format');
    format.dataset.format = work.format;
    label.append(format,check,make('span',work.title,'managed-title'));
    row.append(label);
    return row;
  }));
  if (!visible.length) $('managedWorks').append(make('li',query ? 'No matching works.' : cloud ? 'No works in Cloud.' : 'No offline works.'));
  $('importOffline').hidden = !cloud;
  $('uploadOffline').hidden = cloud || !signedIn || !visible.some(canUploadGuest);
  iconButton($('removeOffline'),'trash',cloud ? 'Delete selected works from Cloud' : 'Remove selected works from this device');
  updateStorageActions();
}
function selectedWorks() {
  const ids = new Set([...$('managedWorks').querySelectorAll(':checked')].map(input => input.value));
  return works.filter(work => ids.has(String(work.id)));
}
function updateStorageActions() {
  const selected = selectedWorks();
  $('removeOffline').disabled = storageBusy || !selected.length;
  $('importOffline').disabled = storageBusy || !selected.some(work => work.noOfflineCopy);
  $('uploadOffline').disabled = storageBusy || !selected.some(canUploadGuest);
  $('localWorks').disabled = $('cloudWorks').disabled = storageBusy;
}
$('managedWorks').onchange = updateStorageActions;
$('removeOffline').onclick = () => runStorageAction(storageView === 'cloud' ? 'delete-cloud' : 'delete-local');
$('importOffline').onclick = () => runStorageAction('import');
$('uploadOffline').onclick = async () => {
  if (!signedIn || storageView !== 'local' || storageBusy) return;
  const ids = new Set(selectedWorks().filter(canUploadGuest).map(work => work.id));
  if (!ids.size) return;
  storageBusy = true;
  updateStorageActions();
  let pending;
  try { pending = await queueGuestUpload(ids); }
  catch (error) { notify(error.message || 'Could not queue the selected works.'); }
  finally { storageBusy = false; updateStorageActions(); }
  if (!pending) return;
  if (navigator.onLine) await syncLibrary(true);
  else showAccountMessage('Sync queued','Connect to the internet to finish uploading the selected works.');
};
async function runStorageAction(action) {
  if (storageBusy) return;
  const selected = selectedWorks().filter(work => action !== 'import' || work.noOfflineCopy);
  if (!selected.length) return;
  if (action === 'delete-cloud' && !confirm('Permanently delete the selected works from Cloud? Any copies on this device will be kept.')) return;
  if (action === 'delete-local' && selected.some(work => !work.cloudPath || work.cloudRemoved)
    && !confirm('Remove the selected works from this device? Works without a Cloud copy will be permanently removed.')) return;
  storageBusy = true;
  updateStorageActions();
  try {
    await changeCopies(selected,action);
    renderManagedWorks();
    refreshLibrary();
  } catch { notify('Could not update the selected works.'); }
  finally { storageBusy = false; updateStorageActions(); }
}
function refreshLibrary() {
  if (!$('filters').hidden) renderFilters();
  render();
}
async function changeCopies(selected,action) {
  if (action !== 'delete-local' && !signedIn) throw Error('Cloud is unavailable.');
  for (const work of selected) {
    let copy;
    if (action === 'import') copy = await checked((await client()).storage.from('estante-works').download(work.cloudPath));
    if (action === 'delete-cloud') await deleteCloudWork(await client(),owner,work.id);
    await transact(['works','files'],'readwrite',tx => {
      const records = tx.objectStore('works');
      const files = tx.objectStore('files');
      const request = records.get(work.id);
      request.onsuccess = () => {
        const record = request.result;
        if (!record) return;
        if (action === 'import') {
          files.put(copy,work.id);
          records.put({...record,noOfflineCopy:false});
        } else if (action === 'delete-cloud') {
          if (record.noOfflineCopy) removeLocalRecord(records,record);
          else records.put({...record,cloudRemoved:true,cloudPath:undefined,dirtyCloud:undefined,pendingCloud:undefined});
        } else {
          files.delete(work.id);
          if (record.cloudPath && !record.cloudRemoved) records.put({...record,noOfflineCopy:true});
          else removeLocalRecord(records,record);
        }
      };
    });
  }
  works = await loadLibrary();
}
for (const [value,label] of Object.entries(themeNames)) {
  const button = make('button',null,'icon-button');
  button.dataset.value = value;
  iconButton(button,'theme',label);
  button.replaceChildren(themeIcon(value));
  $('skinChoices').append(button);
}
for (const [id,choices,fallback] of [['defaultSkin','skinChoices','light'],['defaultTypeface','typefaceChoices','serif'],['defaultEmphasis',null,null]]) {
  const control = $(id);
  const group = choices && $(choices);
  const buttons = group ? [...group.querySelectorAll('button')] : [];
  const update = () => {
    if (!group) return;
    group.hidden = !control.checked;
    for (const button of buttons) button.setAttribute('aria-pressed',button.dataset.value === (localStorage.getItem(id + '-value') || fallback));
  };
  control.checked = localStorage.getItem(id) === 'on';
  control.onchange = () => { localStorage.setItem(id,control.checked ? 'on' : 'off'); update(); };
  for (const button of buttons) button.onclick = () => { localStorage.setItem(id + '-value',button.dataset.value); update(); };
  update();
}
updateAccountUI();
$('autoSync').checked = signedIn && localStorage.getItem(autoSyncKey) !== 'off';
$('autoSync').onchange = event => {
  localStorage.setItem(autoSyncKey,event.target.checked ? 'on' : 'off');
  if (event.target.checked) scheduleSync();
};
if (recovering) {
  sessionStorage.setItem('estante-recovery',owner);
  showAccount('reset');
} else if (recoveryRequested) {
  showAccount('recover');
  $('accountStatus').textContent = 'This recovery link could not be verified. Contact support for a new link.';
} else if (!signedIn && !localStorage.getItem('guest-selected')) showAccount('login');
if (signedIn) scheduleSync();
window.addEventListener('online',() => scheduleSync());
window.addEventListener('focus',() => scheduleSync());
document.addEventListener('visibilitychange',() => { if (!document.hidden) scheduleSync(); });
if (signedIn) setInterval(() => { if (!document.hidden && !active) scheduleSync(); },30000);
window.addEventListener('storage',event => {
  if (event.key === 'estante-account' && event.newValue !== owner) location.reload();
});

