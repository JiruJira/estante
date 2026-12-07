const projectURL = 'https://isagkvvzvcgsbljjnmgl.supabase.co';
const publicKey = 'sb_publishable__1a-aafBIhw0aEpxvC3VlQ__4PmB2Za';
export const siteURL = 'https://jirujira.github.io/estante/';
export const supportEmail = 'estantearchive.support@gmail.com';
let loading;
export function client() {
  if (!loading) loading = new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    const timer = setTimeout(() => fail(),6000);
    function fail() { clearTimeout(timer); script.remove(); reject(Error('Could not connect to Estante accounts.')); }
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      try { resolve(window.supabase.createClient(projectURL,publicKey)); }
      catch { fail(); }
    };
    document.head.append(script);
  }).catch(error => { loading = null; throw error; });
  return loading;
}
export async function checked(result) {
  const {data,error} = await result;
  if (error) throw Error(error.message);
  return data;
}
export const positionKeys = new Set(['opened','index','chapterTitle','fraction','textAnchor','textComplete','progress','mode','scale','marker','readerSkin','readerTypeface','readerEmphasis','resumePosition','completed','completedChangedAt']);
const localKeys = new Set(['noOfflineCopy','cloudRemoved','cloudPath','pendingCloud','dirtyCloud','hiddenGuest','guestWork']);
export function cloudFields(work) {
  const details = {}, position = {};
  for (const [key,value] of Object.entries(work)) {
    if (key === 'id' || localKeys.has(key)) continue;
    (positionKeys.has(key) ? position : details)[key] = value ?? null;
  }
  return {details,position};
}
export async function listWorks(api,owner) {
  const all = [];
  for (let start = 0; ; start += 500) {
    const rows = await checked(api.from('estante_works').select().eq('owner_id',owner).order('id').range(start,start+499));
    all.push(...rows);
    if (rows.length < 500) return all;
  }
}
export async function writeFields(api,owner,id,changes) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await checked(api.from('estante_works').select().eq('owner_id',owner).eq('id',id).maybeSingle());
    if (!row || row.deleted) return false;
    const update = {};
    let query = api.from('estante_works');
    for (const field of ['details','position']) {
      if (!Object.keys(changes[field] || {}).length) continue;
      update[field] = {...row[field],...changes[field]};
      update[field+'_version'] = row[field+'_version']+1;
    }
    if (!Object.keys(update).length) return true;
    query = query.update(update).eq('owner_id',owner).eq('id',id).eq('deleted',false);
    for (const field of ['details','position']) {
      if (field in update) query = query.eq(field+'_version',row[field+'_version']);
    }
    if ((await checked(query.select('id'))).length) return true;
  }
  throw Error('This work changed on another device. Try syncing again.');
}
export async function uploadRevision(api,owner,work,file,replacing = false) {
  const bucket = api.storage.from('estante-works');
  const path = owner+'/'+work.id+'/'+crypto.randomUUID();
  await checked(bucket.upload(path,file));
  const parts = cloudFields(work);
  parts.details.filePath = path;
  try {
    if (replacing) {
      if (!await writeFields(api,owner,work.id,parts)) throw Error('This work was removed from Cloud.');
    } else {
      await checked(api.from('estante_works').insert({id:work.id,owner_id:owner,...parts}));
    }
  } catch (error) {
    // Keep the revision if a connection failed after committing its database row.
    const row = await api.from('estante_works').select('details').eq('owner_id',owner).eq('id',work.id).maybeSingle();
    if (!row.error && row.data?.details?.filePath !== path) await bucket.remove([path]);
    throw error;
  }
  return path;
}
export async function deleteCloudWork(api,owner,id,removeEverywhere = false) {
  const row = await checked(api.from('estante_works').select('deleted,details').eq('owner_id',owner).eq('id',id).maybeSingle());
  if (row && !row.deleted) {
    const deleted = await checked(api.from('estante_works').update({deleted:true,details:{...row.details,removeEverywhere}}).eq('owner_id',owner).eq('id',id).eq('deleted',false).select('id'));
    if (!deleted.length) throw Error('Could not delete the Cloud work.');
  }
  const bucket = api.storage.from('estante-works');
  const folder = owner+'/'+id;
  while (true) {
    const objects = await checked(bucket.list(folder,{limit:100}));
    if (!objects.length) break;
    await checked(bucket.remove(objects.map(item => folder+'/'+item.name)));
  }
}

export const signupRedirect = location.origin === 'http://127.0.0.1:8000' ? location.origin + '/' : siteURL;
export const recoveryRedirect = signupRedirect === siteURL ? siteURL + '?recover=1' : signupRedirect;
