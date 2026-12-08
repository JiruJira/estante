const decode = new TextDecoder();
const parser = new DOMParser();
const allowed = new Set('p div section article h1 h2 h3 h4 h5 h6 blockquote pre code hr br em strong i b u s small sub sup ol ul li dl dt dd figure figcaption img a span table thead tbody tr th td ruby rt'.split(' '));

function pathFrom(base, href) {
  const url = new URL(href, 'https://epub.invalid/' + base);
  return url.origin === 'https://epub.invalid' ? decodeURIComponent(url.pathname.slice(1)) : '';
}

async function archive(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const data = new DataView(bytes.buffer);
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 65557) && data.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0 || bytes.length < 22 || data.getUint32(end, true) !== 0x06054b50) throw Error('EPUB inválido.');
  const entries = new Map();
  let offset = data.getUint32(end + 16, true);
  for (let i = 0; i < data.getUint16(end + 10, true); i++) {
    if (data.getUint32(offset, true) !== 0x02014b50) throw Error('Índice EPUB inválido.');
    const nameLength = data.getUint16(offset + 28, true);
    const name = decode.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    entries.set(name, { method: data.getUint16(offset + 10, true), packed: data.getUint32(offset + 20, true), size: data.getUint32(offset + 24, true), local: data.getUint32(offset + 42, true) });
    offset += 46 + nameLength + data.getUint16(offset + 30, true) + data.getUint16(offset + 32, true);
  }
  let total = 0;
  return async name => {
    const item = entries.get(name);
    if (!item || item.size > 32_000_000 || total + item.size > 160_000_000) throw Error('Recurso EPUB indisponível.');
    const start = item.local + 30 + data.getUint16(item.local + 26, true) + data.getUint16(item.local + 28, true);
    const content = bytes.slice(start, start + item.packed);
    total += item.size;
    if (item.method === 0) return content;
    if (item.method !== 8) throw Error('Compactação EPUB incompatível.');
    const reader = new Blob([content]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const output = new Uint8Array(item.size);
    let position = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        output.set(value, position);
        position += value.length;
      }
    } finally { await reader.cancel(); }
    if (position !== output.length) throw Error('Tamanho EPUB inválido.');
    return output;
  };
}

function parseHTML(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

export function safeLink(value) {
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol)) return url.href;
  } catch {}
  return '';
}

async function clean(source, resolveImage) {
  const fragment = document.createDocumentFragment();
  async function copy(node, target) {
    if (node.nodeType === Node.TEXT_NODE) { target.append(node.textContent); return; }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tag = node.localName.toLowerCase();
    if (['script', 'style', 'head', 'title', 'iframe', 'object', 'embed', 'form', 'svg', 'math'].includes(tag)) return;
    const element = allowed.has(tag) ? document.createElement(tag) : target;
    if (element !== target && /^endnotes\d*$/.test(node.id)) {
      element.dataset.endNote = node.id;
      element.dataset.nonStory = '';
    }
    if (element !== target && node.matches('.meta.group > h2.heading, h2.toc-heading')) element.dataset.chapterTitle = '';
    if (element !== target && (node.matches('.notes,.summary,.byline,.meta,#preface,#afterword') ||
      (tag === 'blockquote' && /^H[1-6]$/.test(node.previousElementSibling?.tagName || '') && noteHeading.test(node.previousElementSibling.textContent.trim())) ||
      (/^h[1-6]$/.test(tag) && noteHeading.test(node.textContent.trim()) && node.nextElementSibling?.matches('blockquote')) ||
      /^(?:frontmatter|backmatter|toc|titlepage|cover|footnotes|endnotes|glossary)$/.test(node.getAttribute('epub:type') || ''))) {
      element.dataset.nonStory = '';
    }
    if (tag === 'a') {
      const link = node.getAttribute('href') || '';
      const href = safeLink(link);
      if (href) { element.href = href; element.target = '_blank'; element.rel = 'noopener noreferrer'; }
      else if (/^#endnotes\d*$/.test(link)) {
        element.href = '#';
        element.dataset.endNoteLink = link.slice(1);
      }
    }
    if (tag === 'img') {
      const src = await resolveImage(node.getAttribute('src') || '');
      if (!src) { target.append(node.getAttribute('alt') || '[Image unavailable]'); return; }
      element.src = src;
      element.alt = node.getAttribute('alt') || '';
      element.loading = 'lazy';
    }
    if (element !== target) target.append(element);
    for (const child of node.childNodes) await copy(child, element);
  }
  for (const child of source.childNodes) await copy(child, fragment);
  return fragment;
}

export function fanficTitle(title, author, fandom) {
  const text = (title || '').trim();
  const parts = text.split(/\s+[–—-]\s+/);
  if (!author || !fandom || parts.length < 3) return text;
  const authors = author.split(/\s*•\s*/);
  const fandoms = fandom.split(/\s*•\s*/);
  for (let i = parts.length-2; i > 0; i--) {
    const suffix = parts.slice(i+1).join(' - ').toLowerCase();
    if (authors.includes(parts[i]) && fandoms.some(name => suffix === name.toLowerCase() || suffix.startsWith(name.toLowerCase() + ','))) {
      return text.split(/\s+[–—-]\s+/).slice(0,i).join(' - ');
    }
  }
  return text;
}

function fanficMetadata(source) {
  const labels = { rating:'rating', 'archive warning':'warnings', 'archive warnings':'warnings', fandom:'fandom', fandoms:'fandom', relationship:'ship', relationships:'ship', character:'characters', characters:'characters', 'additional tags':'tags', words:'words', chapters:'chapters' };
  const result = {};
  for (const term of source.querySelectorAll('dt')) {
    const field = labels[term.textContent.trim().replace(/:$/, '').toLowerCase()];
    const value = term.nextElementSibling;
    if (!field || value?.localName !== 'dd') continue;
    const links = [...value.querySelectorAll('a')].map(link => link.textContent.trim());
    result[field] = links.length ? links.join(' • ') : value.textContent.trim();
  }
  const title = source.querySelector('#workskin .preface .title, #preface .title, .preface .title, .meta > .title') || source.querySelector('title') || source.querySelector('h1,h2.title');
  const authors = [...source.querySelectorAll('a[rel~="author"]')].map(link => link.textContent.trim()).filter(Boolean);
  const byline = source.querySelector('#preface .byline, .preface .byline, .meta > .byline');
  const original = [...source.querySelectorAll('a[href]')].map(link => safeLink(link.getAttribute('href'))).find(href => /^https?:\/\/(?:www\.)?(?:archiveofourown\.org|ao3\.org)\/works\/\d+(?:[/?#]|$)/i.test(href));
  if (authors.length) result.author = [...new Set(authors)].join(' • ');
  else if (byline) result.author = byline.textContent.trim().replace(/^by\s+/i, '');
  if (title) result.title = fanficTitle(title.textContent,result.author,result.fandom);
  if (original) result.link = original;
  return result;
}

function isArchiveExport(source,metadata) {
  return Boolean(metadata.fandom && (metadata.rating || metadata.warnings) &&
    (metadata.link || source.querySelector('#preface, #chapters, .preface.group')));
}
function htmlSections(wrapper) {
  const exportTitles = [...wrapper.children].map(node => node.matches('h2.toc-heading') ? node :
    node.matches('.meta.group') ? node.querySelector(':scope > h2.heading') : null).filter(Boolean);
  const headings = [...wrapper.querySelectorAll('h1,h2,h3,h4')].filter(heading =>
    !heading.closest('#preface, #afterword, [id^="summary"], [id^="notes"], .summary,.notes') && !noteHeading.test(heading.textContent.trim()));
  const numbered = headings.filter(heading => /^(?:(?:chapter|cap[ií]tulo)\s+(?:\d+|[ivxlcdm]+)(?=\s|[:.\-–—]|$)|\d+\s*[:.\-–—]\s*\S)/i.test(heading.textContent.trim()));
  const containers = [...wrapper.querySelectorAll('[id^="chapter-"]')].filter(part =>
    /^chapter-\d+$/.test(part.id) && !part.parentElement?.closest('[id^="chapter-"]') && part.textContent.trim());
  if (numbered.length < 2 && containers.length > 1 && containers.every(part => !/^H[1-6]$/.test(part.tagName))) {
    return containers.map(part => ({part, heading:part.querySelector('h1,h2,h3,h4')}));
  }
  const structural = ['H1','H2'].map(level => headings.filter(heading => heading.tagName === level &&
    !/^(?:summary|chapter summary|resumo|notes|notas)$/i.test(heading.textContent.trim())))
    .find(group => group.length > 1);
  const starts = exportTitles.length ? exportTitles : numbered.length > 1 ? numbered : structural || numbered;
  if (!starts.length) return [{part:wrapper, heading:headings[0]}];
  const edges = starts.map(heading => exportTitles.includes(heading) && heading.parentElement.matches('.meta.group')
    ? heading.parentElement : heading);
  const slice = (start,end) => {
    const range = wrapper.ownerDocument.createRange();
    if (start) range.setStartBefore(start);
    else range.setStart(wrapper,0);
    if (end) range.setEndBefore(end);
    else range.setEnd(wrapper,wrapper.childNodes.length);
    return range.cloneContents();
  };
  const front = slice(null,edges[0]);
  const sections = starts.map((heading,index) => ({part:slice(edges[index],edges[index+1]),heading}));
  if (front.textContent.trim() || front.querySelector('img,table')) sections.unshift({part:front,extra:true});
  return sections;
}

const noteHeading = /^(?:(?:chapter|work|end|final|opening|author(?:['’]s)?)\s+)?(?:summary|notes?)\s*:?$|^(?:resumo|sum[aá]rio|notas?(?:\s+(?:iniciais|finais|do cap[ií]tulo))?)\s*:?$/i;
async function workNotes(root,resolveImage) {
  const sections = [];
  if (!root) return sections;
  const headings = [...root.querySelectorAll('h1,h2,h3,h4,h5,h6,p')].filter(heading =>
    noteHeading.test(heading.textContent.trim()) && (heading.localName !== 'p' || heading.nextElementSibling?.matches('blockquote.userstuff')));
  for (const heading of headings) {
    const part = document.createDocumentFragment();
    part.append(heading.cloneNode(true));
    if (heading.localName === 'p') {
      part.append(heading.nextElementSibling.cloneNode(true));
    } else {
      for (let next = heading.nextElementSibling; next && !/^H[1-6]$/.test(next.tagName) && !next.matches('dl,nav,.byline'); next = next.nextElementSibling) {
        part.append(next.cloneNode(true));
      }
    }
    if (part.childElementCount === 1) continue;
    const section = document.createElement('section');
    section.dataset.nonStory = '';
    const target = heading.closest('[id^=endnotes]');
    if (target && /^endnotes\d*$/.test(target.id)) section.dataset.endNote = target.id;
    section.append(await clean(part,resolveImage));
    sections.push(section);
  }
  for (const note of root.querySelectorAll('.summary,.notes')) {
    if (!note.textContent.trim() || headings.some(heading => note.contains(heading) || heading.nextElementSibling?.contains(note)) ||
      note.parentElement?.closest('.summary,.notes')) continue;
    const section = document.createElement('section');
    section.dataset.nonStory = '';
    const target = note.closest('[id^=endnotes]');
    if (target && /^endnotes\d*$/.test(target.id)) section.dataset.endNote = target.id;
    section.append(await clean(note,resolveImage));
    sections.push(section);
  }
  for (const link of root.querySelectorAll('.endnote-link')) {
    const section = document.createElement('section');
    section.dataset.nonStory = '';
    section.append(await clean(link.cloneNode(true),resolveImage));
    sections.push(section);
  }
  return sections;
}

function attachNotes(chapters,opening,ending) {
  const story = chapters.filter(chapter => !chapter.extra);
  if (!story.length) return;
  const first = story[0];
  const last = story.at(-1);
  const heading = [...first.body.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(node => node.textContent.trim() === first.title &&
    (node.hasAttribute('data-chapter-title') || !node.closest('[data-non-story]')));
  const newNotes = (chapter,notes) => notes.filter(note => {
    const paragraphs = [...note.querySelectorAll('p,blockquote,li')].map(part => part.textContent.trim()).filter(Boolean);
    return paragraphs.length ? !paragraphs.every(part => chapter.body.textContent.includes(part)) : !chapter.body.textContent.includes(note.textContent);
  });
  const front = newNotes(first,opening);
  if (heading) heading.after(...front);
  else first.body.prepend(...front);
  last.body.append(...newNotes(last,ending));
}

export function extraTitle(title) {
  return /^(?:(?:nota[s]?|note[s]?) (?:do |da |de |by )?(?:autor[ae]?|tradutor[ae]?|author|translator)|(?:author|translator)['’]s? notes?|(?:chapter|end) notes?|foreword|pref[aá]cio|introdu[cç][aã]o|introduction|sum[aá]rio|contents|table of contents|gloss[aá]rio|glossary|afterword|posf[aá]cio|appendix|ap[eê]ndice|acknowledg(?:e)?ments|agradecimentos|cover|capa|title page|copyright|bibliography)(?:\s*[:.\-–—].*)?$/i.test(title.trim());
}
export function wordCount(text) {
  return (text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length;
}
function measure(chapters) {
  for (const chapter of chapters) {
    if (chapter.extra) { chapter.words = 0; continue; }
    let total = 0;
    let excluded = false;
    function add(node) {
      if (node.nodeType === Node.TEXT_NODE) { if (!excluded) total += wordCount(node.textContent); return; }
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.matches('[data-non-story],sup:has([data-note])')) return;
        if (node.matches('h1,h2,h3,h4,h5,h6')) {
          excluded = extraTitle(node.textContent);
          return;
        }
      }
      for (const child of node.childNodes) add(child);
    }
    // Count whole blocks so an inline emphasis or hyperlink does not split a word.
    function countBlock(node) {
      if (node.nodeType !== Node.ELEMENT_NODE || !node.matches('p,li,pre,blockquote,td')) {
        if (node.nodeType === Node.ELEMENT_NODE && node.matches('[data-non-story],h1,h2,h3,h4,h5,h6')) return add(node);
        if (node.nodeType === Node.TEXT_NODE) return add(node);
        for (const child of node.childNodes) countBlock(child);
        return;
      }
      if (!excluded && !node.matches('[data-non-story]')) {
        const copy = node.cloneNode(true);
        copy.querySelectorAll('[data-non-story],sup:has([data-note])').forEach(child => child.remove());
        total += wordCount(copy.textContent);
      }
    }
    countBlock(chapter.body);
    chapter.words = total;
  }
  const story = chapters.filter(chapter => !chapter.extra);
  return {words:String(story.reduce((total,chapter) => total+chapter.words,0)),chapters:String(story.length)};
}

async function readWord(file, content) {
  const get = await archive(file);
  const xml = async name => {
    const doc = parser.parseFromString(decode.decode(await get(name)), 'application/xml');
    if (doc.querySelector('parsererror')) throw Error('Invalid Word document.');
    return doc;
  };
  const documentXml = await xml('word/document.xml');
  const body = [...documentXml.documentElement.children].find(node => node.localName === 'body');
  if (!body) throw Error('This Word document has no readable content.');
  const word = body.namespaceURI;
  const children = (node, name) => [...(node?.children || [])].filter(child => child.namespaceURI === word && child.localName === name);
  const child = (node, name) => children(node,name)[0];
  const value = (node,name = 'val') => node?.getAttributeNS(word,name);
  const stylesXml = await xml('word/styles.xml').catch(() => null);
  const styles = new Map(children(stylesXml?.documentElement,'style').map(style => [value(style,'styleId'),style]));
  function levelOf(paragraph) {
    const props = child(paragraph,'pPr');
    const direct = value(child(props,'outlineLvl'));
    if (direct != null) return Number(direct);
    const visited = new Set();
    let id = value(child(props,'pStyle'));
    while (id && !visited.has(id)) {
      visited.add(id);
      const style = styles.get(id);
      const outline = value(child(child(style,'pPr'),'outlineLvl'));
      if (outline != null) return Number(outline);
      const named = [id,value(child(style,'name'))].map(name => name?.match(/^(?:heading|t[ií]tulo)\s*([1-9])$/i)).find(Boolean);
      if (named) return Number(named[1])-1;
      id = value(child(style,'basedOn'));
    }
    return 9;
  }
  const paragraphs = new Map(children(body,'p').map(paragraph => [paragraph,{
    level:levelOf(paragraph),
    title:[...paragraph.getElementsByTagNameNS(word,'t')].map(text => text.textContent).join('').trim()
  }]));
  const chapterLevel = [...paragraphs.values()].reduce((level,info) => info.title ? Math.min(level,info.level) : level,9);
  const metadata = {};
  const core = await xml('docProps/core.xml').catch(() => null);
  for (const [tag,field] of [['title','title'],['creator','author']]) {
    const text = core?.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', tag)[0]?.textContent.trim();
    if (text) metadata[field] = text;
  }
  const chapters = [];
  const urls = [];
  if (!content) return {metadata,chapters,urls};
  const notes = new Map();

  const relationships = await xml('word/_rels/document.xml.rels').catch(() => null);
  const related = new Map([...relationships?.documentElement.children || []].map(node => [node.getAttribute('Id'),node]));
  const reference = (node,name) => [...node.attributes].find(attribute => attribute.localName === name)?.value;
  const images = new Map();
  async function render(node, target) {
    if (node.namespaceURI !== word || ['del','instrText','pPr','rPr','tblPr','trPr','tcPr'].includes(node.localName)) return;
    switch (node.localName) {
      case 't': target.append(node.textContent); return;
      case 'tab': target.append(' '); return;
      case 'br':
      case 'cr': target.append(document.createElement('br')); return;
      case 'drawing': {
        const blip = node.getElementsByTagNameNS('*','blip')[0];
        const relation = blip && related.get(reference(blip,'embed'));
        if (!relation || relation.getAttribute('TargetMode') === 'External') return;
        const filename = pathFrom('word/document.xml',relation.getAttribute('Target'));
        const mime = {png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp'}[filename.split('.').pop().toLowerCase()];
        if (!mime) return;
        if (!images.has(filename)) {
          try {
            const url = URL.createObjectURL(new Blob([await get(filename)],{type:mime}));
            images.set(filename,url);
            urls.push(url);
          } catch { return; }
        }
        const image = document.createElement('img');
        image.src = images.get(filename);
        image.alt = node.getElementsByTagNameNS('*','docPr')[0]?.getAttribute('descr') || '';
        target.append(image);
        return;
      }
      case 'hyperlink': {
        const href = safeLink(related.get(reference(node,'id'))?.getAttribute('Target'));
        const bookmark = value(node,'anchor');
        if (href || bookmark) {
          const link = document.createElement('a');
          link.href = href || '#';
          if (href) {
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
          } else link.dataset.note = 'bookmark:' + bookmark;
          target.append(link);
          target = link;
        }
        break;
      }
      case 'bookmarkStart': {
        const name = value(node,'name');
        if (!name || name === '_GoBack') return;
        const anchor = document.createElement('span');
        anchor.dataset.bookmark = 'bookmark:' + name;
        target.append(anchor);
        return;
      }
      case 'footnoteReference':
      case 'endnoteReference': {
        const kind = node.localName === 'footnoteReference' ? 'footnote' : 'endnote';
        const id = value(node,'id');
        if (id == null) return;
        const link = document.createElement('a');
        link.href = '#';
        link.dataset.note = kind + ':' + id;
        link.textContent = '[' + id + ']';
        link.setAttribute('aria-label','Note ' + id);
        const superscript = document.createElement('sup');
        superscript.append(link);
        target.append(superscript);
        return;
      }
      case 'r': {
        const props = child(node,'rPr');
        for (const [property,tag] of [['b','strong'],['i','em'],['u','u']]) {
          const setting = child(props,property);
          if (!setting || ['0','false','off','none'].includes(value(setting))) continue;
          const span = document.createElement(tag);
          target.append(span);
          target = span;
        }
        break;
      }
      case 'p':
      case 'tbl':
      case 'tr':
      case 'tc': {
        const level = paragraphs.get(node)?.level ?? 9;
        const tag = node.localName === 'p' ? (level < 9 ? 'h' + Math.min(6,level+1) : 'p') : {tbl:'table',tr:'tr',tc:'td'}[node.localName];
        const element = document.createElement(tag);
        target.append(element);
        target = element;
        break;
      }
    }
    for (const nested of node.children) await render(nested,target);
  }
  try {
    const headings = [...paragraphs.values()].filter(info => info.level === chapterLevel && info.title && !extraTitle(info.title) && info.title !== metadata.title);
    const numbered = headings.filter(info => /^(?:(?:cap[ií]tulo|chapter)\s+\d+|\d+\s*[:.\-–—])/i.test(info.title));
    const first = (numbered.length > 1 ? numbered : headings)[0];
    let chapter = {title:first ? 'Front matter' : metadata.title || 'Document',body:document.createDocumentFragment(),extra:Boolean(first)};
    let started = !first;
    let legacyIndex = -1;
    function split(title,extra) {
      if (chapter.body.textContent.trim() || chapter.body.querySelector('img,table')) chapters.push(chapter);
      chapter = {title,extra,body:document.createDocumentFragment(),legacyIndex:Math.max(0,legacyIndex)};
    }
    for (const block of body.children) {
      const info = paragraphs.get(block);
      const main = chapterLevel < 9 && info?.level === chapterLevel && info.title;
      if (main) legacyIndex++;
      if (info && (info === first || (started && main && !extraTitle(info.title)))) {
        split(info.title,false);
        started = true;
      } else if (started && info?.level < 9 && extraTitle(info.title)) {
        split(info.title,true);
      }
      await render(block,chapter.body);
    }
    if (chapter.body.childNodes.length) chapters.push(chapter);
    if (!chapters.length) throw Error('O DOCX não tem conteúdo de leitura.');
    for (const {body:part} of chapters) {
      for (const anchor of part.querySelectorAll('[data-bookmark]')) {
        const paragraph = anchor.closest('p,h1,h2,h3,h4,h5,h6,td');
        const content = document.createDocumentFragment();
        if (paragraph?.textContent.trim()) content.append(paragraph.cloneNode(true));
        if (!content.childNodes.length && anchor.nextElementSibling) content.append(anchor.nextElementSibling.cloneNode(true));
        if (content.childNodes.length) notes.set(anchor.dataset.bookmark,content);
      }
    }
    for (const kind of ['footnote','endnote']) {
      const part = await xml('word/' + kind + 's.xml').catch(() => null);
      for (const note of children(part?.documentElement,kind)) {
        if (value(note,'type')) continue;
        const fragment = document.createDocumentFragment();
        for (const block of note.children) await render(block,fragment);
        if (fragment.childNodes.length) notes.set(kind + ':' + value(note,'id'),fragment);
      }
    }
    Object.assign(metadata,measure(chapters));
    return {metadata,chapters,urls,notes};
  } catch (error) {
    urls.forEach(url => URL.revokeObjectURL(url));
    throw error;
  }
}

export async function readText(file, format, area, content = true) {
  if (format === 'docx') return readWord(file,content);
  if (format === 'html') {
    const source = parseHTML(await file.text());
    const metadata = fanficMetadata(source);
    metadata.archiveExport = isArchiveExport(source,metadata);
    if (!content) return {metadata,chapters:[],urls:[]};
    const resolveImage = async src => /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(src) ? src : '';
    const preface = source.querySelector('#preface');
    const afterword = source.querySelector('#afterword');
    const opening = await workNotes(preface,resolveImage);
    const ending = await workNotes(afterword,resolveImage);
    preface?.remove();
    afterword?.remove();
    const wrapper = source.querySelector('#chapters') || source;
    const chapters = await Promise.all(htmlSections(wrapper).map(async ({part,heading,extra}, index) => ({
      title: extra ? 'Front matter' : heading?.textContent.trim() || `Chapter ${index + 1}`,
      extra,
      body: await clean(part,resolveImage)
    })));
    for (const chapter of chapters) chapter.extra ||= extraTitle(chapter.title);
    attachNotes(chapters,opening,ending);
    Object.assign(metadata,measure(chapters));
    return { metadata, chapters, urls: [] };
  }
  const get = await archive(file);
  const xml = async name => parser.parseFromString(decode.decode(await get(name)), 'application/xml');
  const container = await xml('META-INF/container.xml');
  const packagePath = container.getElementsByTagNameNS('*', 'rootfile')[0]?.getAttribute('full-path');
  if (!packagePath) throw Error('O EPUB não tem um índice de leitura.');
  const opf = await xml(packagePath);
  const manifest = new Map([...opf.getElementsByTagNameNS('*', 'item')].map(item => [item.getAttribute('id'), item]));
  const paths = [...opf.getElementsByTagNameNS('*', 'itemref')].map(ref => manifest.get(ref.getAttribute('idref'))?.getAttribute('href')).filter(Boolean);
  const metadata = {};
  const urls = [];
  const chapters = [];
  const imageCache = new Map();
  const opening = [];
  const ending = [];
  try {
    if (paths.length) {
      const first = parseHTML(decode.decode(await get(pathFrom(packagePath,paths[0]))));
      const details = fanficMetadata(first);
      if (isArchiveExport(first,details)) Object.assign(metadata,details,{archiveExport:true});
      else if (area === 'fics') Object.assign(metadata,details);
    }
    for (const [tag, field] of [['title','title'],['creator','author']]) {
      const value = opf.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', tag)[0]?.textContent.trim();
      if (value && !metadata[field]) metadata[field] = value;
    }
    if (area === 'fics' && metadata.title) metadata.title = fanficTitle(metadata.title,metadata.author,metadata.fandom);
    if (!content) return { metadata, chapters, urls };
    for (const href of paths) {
      const path = pathFrom(packagePath, href);
      const source = parseHTML(decode.decode(await get(path)));
      if (!metadata.archiveExport) {
        const details = fanficMetadata(source);
        if (isArchiveExport(source,details)) Object.assign(metadata,details,{archiveExport:true});
      }
      const resolveImage = async src => {
        const image = pathFrom(path, src);
        const mime = { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif', webp:'image/webp', avif:'image/avif' }[image.split('.').pop().toLowerCase()];
        if (!mime) return '';
        if (!imageCache.has(image)) {
          try {
            const url = URL.createObjectURL(new Blob([await get(image)], {type:mime}));
            imageCache.set(image, url);
            urls.push(url);
          } catch { return ''; }
        }
        return imageCache.get(image);
      };
      let workMetadataPage = false;
      {
        const preface = source.querySelector('#preface');
        const afterword = source.querySelector('#afterword');
        workMetadataPage = Boolean(preface || afterword);
        opening.push(...await workNotes(preface,resolveImage));
        ending.push(...await workNotes(afterword,resolveImage));
        preface?.remove();
        afterword?.remove();
      }
      if (workMetadataPage && !source.textContent.trim() && !source.querySelector('img')) continue;
      const sections = htmlSections(source.querySelector('#chapters') || source);
      for (const {part,heading,extra:front} of sections) {
        const title = front ? 'Front matter' : heading?.textContent.trim() || source.querySelector('title')?.textContent.trim() || `Chapter ${chapters.length + 1}`;
        const body = await clean(part,resolveImage);
        const extra = Boolean(front || extraTitle(title) || part.querySelector('nav[epub\\:type="toc"], [epub\\:type="cover"], [epub\\:type="titlepage"], [epub\\:type="frontmatter"], [epub\\:type="backmatter"]'));
        chapters.push({title,body,extra});
      }
    }
    if (!chapters.length) throw Error('O EPUB não tem capítulos legíveis.');
    attachNotes(chapters,opening,ending);
    Object.assign(metadata,measure(chapters));
    return { metadata, chapters, urls };
  } catch (error) {
    urls.forEach(url => URL.revokeObjectURL(url));
    throw error;
  }
}
