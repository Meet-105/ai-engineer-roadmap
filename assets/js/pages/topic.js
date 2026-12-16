import { html, useCallback, useEffect, useMemo, useRef, useState } from '../lib/preact.js';
import { useApp } from '../lib/app-context.js';
import { loadGlossary, loadTopic } from '../lib/data.js';
import { Icon } from '../lib/icons.js';
import { copyText, cx, formatDate, fmtInt } from '../lib/util.js';
import { topicHref } from '../lib/router.js';
import { openOverlay, toast } from '../lib/overlay.js';
import { editorMode, getPref, readingViewKey, setPref } from '../lib/prefs.js';
import { recordReading, recordVisit, setDone, useProgress } from '../lib/progress.js';
import { GenUIAnswer } from '../genui/runtime.js';
import { compileGlossary, createEditorial } from '../genui/editorial.js';
import { SceneCard } from '../viz/kit.js';
import { SharedConcepts, TopicRelations } from '../viz/topic-map-viz.js';
import { VisualTab } from './topic-visual.js';

const TABS = [
  { id: 'guide', label: 'Study guide', icon: 'book-open' },
  { id: 'visual', label: 'Visual explainers', icon: 'sparkles', badge: 'Interactive' },
];

const loadScenes = (slug) =>
  import(`../viz/topics/${slug}.js`).then(
    (mod) => mod.default,
    (error) => {
      console.error(error);
      return null;
    },
  );

function linkify(text) {
  return text.split(/(https?:\/\/[^\s)\]>]+)/g).map((part, i) =>
    i % 2 ? html`<a href=${part} target="_blank" rel="noopener noreferrer">${part}</a>` : part,
  );
}

function scrollToSection(id, smooth = true) {
  const el = document.getElementById(`s-${id}`);
  if (!el) return false;
  el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  return true;
}

const hiddenLabel = (o) => `${o.number ? `${o.number} · ` : ''}Personal note (hidden)`;
/** A heading as the current view shows it: with the adapted examples, or as shared ("Show original"). */
const headingText = (o, clean) => (clean ? o.text : o.original || o.text);
const sectionLabel = (o, clean) => (clean && o.hidden ? hiddenLabel(o) : headingText(o, clean));

/* ---------------------------------------------------------- original-only parts */

function PromptCard({ prompt }) {
  const long = prompt.length > 700;
  const [open, setOpen] = useState(!long);
  return html`<section class="prompt-card" aria-label="Prompt">
    <div class="prompt-card__head">
      <span class="prompt-card__avatar"><${Icon} name="user" size=${15} /></span>
      <span>Prompt <span class="prompt-card__label">— the question that was asked</span></span>
    </div>
    <p class=${cx('prompt-card__text', open ? 'is-open' : 'is-collapsed')}>${linkify(prompt)}</p>
    ${long &&
    html`<button class="btn btn--sm btn--ghost prompt-card__toggle" type="button" aria-expanded=${open} onClick=${() => setOpen(!open)}>
      <${Icon} name=${open ? 'chevron-up' : 'chevron-down'} size=${15} /> ${open ? 'Show less' : 'Show full prompt'}
    </button>`}
  </section>`;
}

function Recap({ recap, thoughts }) {
  if (!recap) return null;
  return html`<details class="recap">
    <summary><${Icon} name="chevron-right" size=${14} /> ${recap}</summary>
    ${thoughts?.length > 0 &&
    html`<ul>
      ${thoughts.map((t, i) => html`<li key=${i}>${t.summary}${t.content ? html`<div>${t.content}</div>` : null}</li>`)}
    </ul>`}
  </details>`;
}

function showFollowup(prompt, topic) {
  openOverlay({
    label: 'Suggested follow-up',
    body: html`<div class="followup">
      <h3>Suggested follow-up</h3>
      <p class="muted">ChatGPT offered to continue the conversation with this prompt:</p>
      <blockquote>${prompt}</blockquote>
      <div class="followup__actions">
        <button class="btn btn--primary" type="button" onClick=${() => copyText(prompt).then((ok) => ok && toast('Prompt copied'))}>
          <${Icon} name="copy" size=${15} /> Copy prompt
        </button>
        ${topic.continueUrl &&
        html`<a class="btn" href=${topic.continueUrl} target="_blank" rel="noopener noreferrer">Continue in ChatGPT <${Icon} name="external-link" size=${14} /></a>`}
      </div>
    </div>`,
  });
}

/* ------------------------------------------------------------------- header */

function ReadingView({ mode, onChange }) {
  return html`<div class="view-toggle" role="group" aria-label="Reading view">
    <button type="button" aria-pressed=${mode === 'clean'} class=${cx(mode === 'clean' && 'is-on')} onClick=${() => onChange('clean')}
      title="Study-guide text with everyday examples where a guide's were adapted; personal notes, the prompt, follow-up suggestions and web images are tucked away">
      <${Icon} name="book-open" size=${15} /> Clean view
    </button>
    <button type="button" aria-pressed=${mode === 'original'} class=${cx(mode === 'original' && 'is-on')} onClick=${() => onChange('original')}
      title="The conversation exactly as shared, including the original examples, the prompt, personal notes, follow-up suggestions and web images">
      <${Icon} name="eye" size=${15} /> Show original
    </button>
  </div>`;
}

function TopicSummary({ app, meta }) {
  const incoming = app.incoming[meta.slug] || [];
  const outgoing = app.outgoing[meta.slug] || [];
  const ref = (slug) => {
    const t = app.bySlug[slug];
    return html`<a key=${slug} href=${topicHref(slug)} style=${{ '--phase': app.phaseById[t.phase].color }}><span class="phase-dot"></span>${t.order}. ${t.title}</a>`;
  };
  return html`<section class="topic-summary" aria-label="About this topic">
    <div class="topic-summary__row">
      <span class="topic-summary__label"><${Icon} name="target" size=${14} /> You'll learn</span>
      <div class="topic-summary__chips">
        ${meta.chips.map((c) =>
          c.section
            ? html`<a key=${c.text} class="chip chip--link" href=${topicHref(meta.slug, 'guide', c.section)}>${c.text}</a>`
            : html`<span key=${c.text} class="chip">${c.text}</span>`,
        )}
      </div>
    </div>
    <div class="topic-summary__row">
      <span class="topic-summary__label"><${Icon} name="arrow-left" size=${14} /> Builds on</span>
      <div class="topic-summary__refs">${incoming.length ? incoming.map((r) => ref(r.from)) : html`<span class="muted">Nothing: a good place to start.</span>`}</div>
    </div>
    <div class="topic-summary__row topic-summary__row--next">
      <span class="topic-summary__label"><${Icon} name="arrow-right" size=${14} /> Leads to</span>
      <div class="topic-summary__refs">${outgoing.length ? outgoing.map((r) => ref(r.to)) : html`<span class="muted">The end of the roadmap; try the <a href="#/capstone">capstone project</a>.</span>`}</div>
    </div>
  </section>`;
}

function ProgressBadge({ slug }) {
  const progress = useProgress();
  const p = progress.topics[slug];
  if (p?.done) return html`<span class="progress-badge is-done"><${Icon} name="check-circle" size=${14} /> Completed</span>`;
  if (p?.read > 0.02) return html`<span class="progress-badge"><${Icon} name="clock" size=${14} /> ${Math.round(p.read * 100)}% read</span>`;
  return null;
}

/* ---------------------------------------------------------------------- toc */

function useSections(meta, dropHidden) {
  return useMemo(() => {
    const groups = [];
    for (const o of meta.outline) {
      if (!o.top || o.kind === 'doc' || (dropHidden && o.hidden)) continue;
      if (o.kind === 'part' || o.kind === 'section') groups.push({ ...o, subs: [] });
      else if (o.kind === 'sub' && groups.length) groups[groups.length - 1].subs.push(o);
    }
    return groups;
  }, [meta, dropHidden]);
}

function Toc({ groups, active, slug, clean }) {
  const label = (o) => sectionLabel(o, clean);
  const link = (o, on) => html`<a href=${topicHref(slug, 'guide', o.id)} class=${cx(on && 'is-active')} aria-current=${on ? 'location' : undefined}
    onClick=${() => scrollToSection(o.id)}>${label(o)}</a>`;
  return html`<nav class="toc" aria-label="Sections">
    <p class="toc__title"><${Icon} name="list" size=${14} /> On this page</p>
    <ol>
      ${groups.map((g) => {
        const open = active.main === g.id && g.subs.length > 0 && !(clean && g.hidden);
        return html`<li key=${g.id} class=${cx(`toc__${g.kind}`, clean && g.hidden && 'is-hidden')}>
          ${link(g, active.main === g.id && !active.sub)}
          ${open &&
          html`<ol class="toc__subs">
            ${g.subs.map((s) => html`<li key=${s.id} class=${cx(clean && s.hidden && 'is-hidden')}>${link(s, active.sub === s.id)}</li>`)}
          </ol>`}
        </li>`;
      })}
      <li class="toc__end">${link({ id: 'wrap-up', text: 'Wrap-up' }, active.main === 'wrap-up')}</li>
    </ol>
  </nav>`;
}

const SCROLL_KEYS = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);

/**
 * The bar hides while the reader scrolls down (it would sit on what they are reading) and while
 * it would cover an open visual explainer; scrolling up brings it back. Jumps made by links
 * (deep links, the sidebar, the bar's own buttons) do not hide it, and it stays while hovered or
 * focused from the keyboard, so it does not vanish while in use.
 */
function useNavHidden(navRef) {
  const [hidden, setHidden] = useState(false);
  const state = useRef({ keepUntil: 0, away: false });
  useEffect(() => {
    const hover = window.matchMedia('(hover: hover)');
    let lastY = window.scrollY;
    let inputAt = -Infinity;
    let frame = 0;
    const check = () => {
      frame = 0;
      const s = state.current;
      const now = performance.now();
      const y = window.scrollY;
      if (Math.abs(y - lastY) > 4) {
        // only the reader's own scrolling (wheel, touch, keys) sends the bar away
        if (y < lastY) s.away = false;
        else if (now - inputAt < 800) s.away = true;
        lastY = y;
      }
      const nav = navRef.current;
      if (!nav) return;
      if (now < s.keepUntil || (hover.matches && nav.matches(':hover')) || nav.querySelector(':focus-visible')) {
        s.away = false;
        setHidden(false);
        return;
      }
      const box = nav.getBoundingClientRect();
      const bandTop = window.innerHeight - 90;
      const overVisual = [...document.querySelectorAll('.ed-scene-open')].some((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > bandTop && r.top < window.innerHeight && r.right > box.left - 12 && r.left < box.right + 12;
      });
      setHidden(overVisual || s.away);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    // the latest input decides: a click or another key means the next jump is a link's, not the reader's
    const onInput = (e) => {
      const scrolls =
        e.type === 'keydown' ? SCROLL_KEYS.has(e.key) : e.type === 'pointerdown' ? e.target === document.documentElement : true;
      inputAt = scrolls ? performance.now() : -Infinity;
    };
    const inputs = ['wheel', 'touchmove', 'keydown', 'pointerdown'];
    inputs.forEach((type) => window.addEventListener(type, onInput, { passive: true, capture: true }));
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    // opening or closing a visual changes the page height without scrolling
    const resize = new ResizeObserver(schedule);
    resize.observe(document.body);
    return () => {
      inputs.forEach((type) => window.removeEventListener(type, onInput, { capture: true }));
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  const keep = useCallback(() => {
    state.current.keepUntil = performance.now() + 1600;
    state.current.away = false;
    setHidden(false);
  }, []);
  return [hidden, keep];
}

function SectionNav({ groups, active, slug, clean }) {
  const navRef = useRef(null);
  const [hidden, keep] = useNavHidden(navRef);
  const all = [...groups, { id: 'wrap-up', text: 'Wrap-up' }];
  const i = all.findIndex((g) => g.id === active.main);
  if (i < 0) return null;
  const prev = all[i - 1];
  const next = all[i + 1];
  const current = all[i];
  return html`<nav ref=${navRef} class=${cx('section-nav', hidden && 'is-hidden')} aria-label="Section navigation">
    ${prev
      ? html`<a class="section-nav__btn" href=${topicHref(slug, 'guide', prev.id)} onClick=${() => {
          keep();
          scrollToSection(prev.id);
        }} aria-label=${`Previous section: ${sectionLabel(prev, clean)}`}>
          <${Icon} name="chevron-up" size=${17} />
        </a>`
      : html`<span class="section-nav__btn is-disabled" aria-hidden="true"><${Icon} name="chevron-up" size=${17} /></span>`}
    <span class="section-nav__label"><span class="section-nav__count">${i + 1}/${all.length}</span> ${sectionLabel(current, clean)}</span>
    ${next
      ? html`<a class="section-nav__btn" href=${topicHref(slug, 'guide', next.id)} onClick=${() => {
          keep();
          scrollToSection(next.id);
        }} aria-label=${`Next section: ${sectionLabel(next, clean)}`}>
          <${Icon} name="chevron-down" size=${17} />
        </a>`
      : html`<span class="section-nav__btn is-disabled" aria-hidden="true"><${Icon} name="chevron-down" size=${17} /></span>`}
  </nav>`;
}

/* ------------------------------------------------------------------ wrap-up */

function WrapUp({ app, meta, clean }) {
  const progress = useProgress();
  const done = !!progress.topics[meta.slug]?.done;
  const byId = useMemo(() => Object.fromEntries(meta.outline.filter((o) => o.top).map((o) => [o.id, o])), [meta]);
  const pick = (ids) => ids.map((id) => byId[id]).filter(Boolean);
  const next = app.topics[meta.order];
  const card = (icon, title, items, empty) => html`<div class="wrap-up__card">
    <h3><${Icon} name=${icon} size=${17} /> ${title}</h3>
    ${items.length
      ? html`<ul>${items.map((o) => html`<li key=${o.id}><a href=${topicHref(meta.slug, 'guide', o.id)} onClick=${() => scrollToSection(o.id)}>${headingText(o, clean)}</a></li>`)}</ul>`
      : html`<p class="muted">${empty}</p>`}
  </div>`;
  return html`<section class="wrap-up" id="s-wrap-up" aria-labelledby="wrap-up-title">
    <h2 id="wrap-up-title" class="wrap-up__title">Wrap-up</h2>
    <p class="wrap-up__lead">The parts of this guide that sum it up, test you and point further, then where the topic sits on the roadmap.</p>
    <div class="wrap-up__grid">
      ${card('lightbulb', 'Key takeaways', pick([...meta.closing.together, ...meta.closing.takeaways]), 'This guide has no separate summary section; skim the section headings in the sidebar.')}
      ${card('list-checks', 'Check yourself', pick(meta.closing.check), 'No question set in this guide; try explaining each section heading out loud.')}
      ${card('graduation-cap', 'Go deeper', pick(meta.closing.deeper), 'No further reading listed in this guide.')}
    </div>
    <div class="wrap-up__block">
      <h3>Where this topic fits</h3>
      <${TopicRelations} app=${app} slug=${meta.slug} />
    </div>
    <div class="wrap-up__block">
      <h3>Concepts shared with other guides</h3>
      <${SharedConcepts} app=${app} slug=${meta.slug} />
    </div>
    <div class="wrap-up__done">
      <button type="button" class=${cx('btn', !done && 'btn--primary')} aria-pressed=${done} onClick=${() => setDone(meta.slug, !done)}>
        <${Icon} name=${done ? 'check-circle' : 'circle'} size=${16} /> ${done ? 'Completed' : 'Mark topic as complete'}
      </button>
      ${next
        ? html`<a class="btn" href=${topicHref(next.slug)}>Next: ${next.title} <${Icon} name="arrow-right" size=${15} /></a>`
        : html`<a class="btn" href="#/capstone">Capstone project <${Icon} name="arrow-right" size=${15} /></a>`}
    </div>
  </section>`;
}

function SourceNote({ topic, meta }) {
  const when = [meta.model, meta.createTime && formatDate(meta.createTime)].filter(Boolean).join(', ');
  const adapted = topic.editorial?.adapted;
  return html`<aside class="original-note">
    <${Icon} name="info" size=${16} />
    <div>
      <p>
        Source: the shared ChatGPT conversation “${topic.chatTitle}”${when ? ` (${when})` : ''}.
        ${adapted
          ? ' Its examples are adapted for beginners: where the guide used enterprise-security examples, this site shows everyday ones, made-up names included. The clean view also tucks away personal notes, the prompt, follow-up suggestions and web images; '
          : ' The text is as shared. The clean view only tucks away personal notes, the prompt, follow-up suggestions and web images; '}
        <strong>Show original</strong> brings back everything exactly as shared. Interactive elements are re-created by this site.
      </p>
      ${topic.anonymized
        ? html`<p>Example names in this guide were changed for privacy, so the original share is not linked.</p>`
        : topic.shareUrl && html`<p><a href=${topic.shareUrl} target="_blank" rel="noopener noreferrer">View the original ChatGPT share <${Icon} name="external-link" size=${13} /></a></p>`}
    </div>
  </aside>`;
}

/** Adapted guides: which names are made up, with the shared text one click away. */
function ExamplesNote({ note, clean, onModeChange, editor }) {
  return html`<aside class=${cx('examples-note', !clean && 'is-original')} aria-label="About the examples">
    <${Icon} name=${clean ? 'sparkles' : 'eye'} size=${16} />
    <div>
      <p class="examples-note__head">
        <strong>${clean ? 'About the examples' : 'Original examples, as shared'}</strong>
        ${editor &&
        html`<button type="button" class="ed-link-btn" onClick=${() => onModeChange(clean ? 'original' : 'clean')}>
          ${clean ? 'Show original' : 'Show the adapted examples'}
        </button>`}
      </p>
      <p>
        ${clean
          ? note
          : 'You are reading this guide exactly as it was shared, with its original enterprise-security examples. The clean view replaces them with everyday ones, which the visual explainers always use.'}
      </p>
    </div>
  </aside>`;
}

/* --------------------------------------------------------------------- guide */

function GuideTab({ app, meta, state, section, active, mode, onModeChange }) {
  const [ready, setReady] = useState(false);
  const [current, setCurrent] = useState({ main: null, sub: null });
  const articleRef = useRef(null);
  const progressRef = useRef(null);
  const saved = useRef({ at: 0, fraction: 0 });
  const clean = mode === 'clean';
  const editor = editorMode();
  const groups = useSections(meta, clean && !editor);
  const topic = state.topic;

  const glossary = useMemo(
    () => (state.status === 'ready' ? compileGlossary(state.glossary, meta.slug, meta.order, app.bySlug, { examples: clean }) : []),
    [state, meta, clean],
  );
  const renderScene = useCallback(
    (scene, index, level) => html`<${SceneCard} scene=${scene} meta=${meta} index=${index} idPrefix="iscene" level=${level} inline />`,
    [meta],
  );
  const editorial = useMemo(
    () => (state.status === 'ready' ? createEditorial({ app, meta, topic, mode, scenes: state.scenes, renderScene, glossary }) : null),
    [state, mode, glossary, renderScene],
  );

  // Deep links: late layout shifts (math, highlighting, images) can move the target, so
  // re-pin it a few times unless the reader has started scrolling.
  useEffect(() => {
    if (!(ready && active && section)) return undefined;
    let expected = null;
    const pin = () => {
      if (expected !== null && Math.abs(window.scrollY - expected) > 4) return;
      scrollToSection(section, false);
      expected = window.scrollY;
    };
    const frame = requestAnimationFrame(pin);
    const timers = [250, 700, 1500].map((ms) => setTimeout(pin, ms));
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  }, [ready, active, section]);

  // Switching the reading view changes what is above the reader: keep the current section in view.
  const lastMode = useRef(mode);
  useEffect(() => {
    if (lastMode.current === mode) return;
    lastMode.current = mode;
    if (current.main && window.scrollY > 200) requestAnimationFrame(() => scrollToSection(current.sub || current.main, false));
  }, [mode]);

  useEffect(() => {
    if (!ready || !active) return undefined;
    const ids = [...groups.flatMap((g) => [g.id, ...g.subs.map((s) => s.id)]), 'wrap-up'];
    const mains = new Set([...groups.map((g) => g.id), 'wrap-up']);
    let frame = 0;
    const update = () => {
      frame = 0;
      // A heading counts as current once it reaches the upper third of the window, not only the very top.
      const line = Math.max(150, window.innerHeight * 0.35);
      let main = null;
      let sub = null;
      for (const id of ids) {
        const el = document.getElementById(`s-${id}`);
        if (!el || !el.offsetParent) continue;
        if (el.getBoundingClientRect().top > line) break;
        if (mains.has(id)) {
          main = id;
          sub = null;
        } else sub = id;
      }
      setCurrent((c) => (c.main === main && c.sub === sub ? c : { main, sub }));
      const article = articleRef.current;
      if (!article) return;
      const rect = article.getBoundingClientRect();
      const total = rect.height - window.innerHeight + 200;
      const fraction = Math.min(1, Math.max(0, (200 - rect.top) / Math.max(total, 1)));
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${fraction})`;
      const now = Date.now();
      if (now - saved.current.at > 2000 && (fraction > saved.current.fraction + 0.01 || main !== saved.current.main)) {
        saved.current = { at: now, fraction, main };
        recordReading(meta.slug, fraction, main);
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [ready, active, groups, mode]);

  if (state.status === 'loading') return html`<div class="state-msg"><div class="spinner"></div>Loading the study guide…</div>`;
  if (state.status === 'error') return html`<div class="state-msg">Could not load this study guide (${state.error.message}).</div>`;

  return html`<div class="guide-layout guide-layout--topic">
    <div class="reading-progress" ref=${progressRef} style=${{ width: '100%', transform: 'scaleX(0)' }} aria-hidden="true"></div>
    <${Toc} groups=${groups} active=${current} slug=${meta.slug} clean=${clean} />
    <div ref=${articleRef} class="guide-article">
      <div class="toc-mobile">
        <label class="sr-only" for="toc-select">Jump to section</label>
        <select id="toc-select" value=${current.main || ''} onChange=${(e) => {
          location.hash = topicHref(meta.slug, 'guide', e.currentTarget.value).slice(1);
        }}>
          <option value="" disabled>Jump to section…</option>
          ${groups.map((g) => html`<option key=${g.id} value=${g.id}>${sectionLabel(g, clean)}</option>`)}
          <option value="wrap-up">Wrap-up</option>
        </select>
      </div>
      ${!clean &&
      html`<div class="original-intro">
        <${PromptCard} prompt=${topic.prompt} />
        <div class="answer-head">
          <span class="answer-head__avatar"><${Icon} name="sparkles" size=${15} /></span>
          <span class="answer-head__who">ChatGPT</span>
          ${(topic.model || topic.createTime) &&
          html`<span class="answer-head__model">${[topic.model, topic.createTime && formatDate(topic.createTime)].filter(Boolean).join(' · ')}</span>`}
        </div>
        <${Recap} recap=${topic.answer.recap} thoughts=${topic.answer.thoughts} />
      </div>`}
      ${topic.editorial?.adapted && html`<${ExamplesNote} note=${topic.editorial.adapted.note} clean=${clean} onModeChange=${onModeChange} editor=${editor} />`}
      <${GenUIAnswer}
        answer=${topic.answer}
        editorial=${editorial}
        outline=${meta.outline}
        onFollowup=${(prompt) => showFollowup(prompt, topic)}
        onReady=${() => setReady(true)}
      />
      ${editor && html`<${SourceNote} topic=${topic} meta=${meta} />`}
      <${WrapUp} app=${app} meta=${meta} clean=${clean} />
    </div>
    ${active && ready && html`<${SectionNav} groups=${groups} active=${current} slug=${meta.slug} clean=${clean} />`}
  </div>`;
}

function Pager({ prev, next }) {
  return html`<nav class="pager" aria-label="Topic navigation">
    ${prev
      ? html`<a class="prev" href=${topicHref(prev.slug)}><small><${Icon} name="arrow-left" size=${13} /> Previous · Topic ${prev.order}</small><strong>${prev.title}</strong></a>`
      : html`<a class="prev" href="#/start"><small><${Icon} name="arrow-left" size=${13} /> Before you start</small><strong>Calling an LLM API</strong></a>`}
    ${next
      ? html`<a class="next" href=${topicHref(next.slug)}><small>Next · Topic ${next.order} <${Icon} name="arrow-right" size=${13} /></small><strong>${next.title}</strong></a>`
      : html`<a class="next" href="#/capstone"><small>Finally <${Icon} name="arrow-right" size=${13} /></small><strong>Capstone project</strong></a>`}
  </nav>`;
}

export function TopicPage({ slug, tab, section }) {
  const app = useApp();
  const meta = app.bySlug[slug];
  const phase = app.phaseById[meta.phase];
  const [state, setState] = useState({ status: 'loading' });
  const [mode, setMode] = useState(() => (editorMode() && getPref(readingViewKey(slug)) === 'original' ? 'original' : 'clean'));
  // the old "Topic map" tab now lives at the end of the guide
  const activeTab = tab === 'visual' ? 'visual' : 'guide';
  const target = tab === 'map' ? 'wrap-up' : section;
  const [guideMounted, setGuideMounted] = useState(activeTab === 'guide');

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    Promise.all([loadTopic(slug), loadGlossary().catch(() => []), loadScenes(slug)])
      .then(([topic, glossary, scenes]) => alive && setState({ status: 'ready', topic, glossary, scenes }))
      .catch((error) => alive && setState({ status: 'error', error }));
    recordVisit(slug);
    document.title = `${meta.title} — AI Engineer Roadmap 2.0`;
    return () => {
      alive = false;
    };
  }, [slug]);

  useEffect(() => {
    if (activeTab === 'guide') setGuideMounted(true);
  }, [activeTab]);

  useEffect(() => {
    // the old Topic map tab became the guide's wrap-up: keep old links working, show the new address
    if (tab === 'map') history.replaceState(null, '', topicHref(slug, 'guide', 'wrap-up'));
  }, [tab, slug]);

  const changeMode = (next) => {
    setMode(next);
    setPref(readingViewKey(slug), next === 'original' ? 'original' : null);
  };

  const prev = app.topics[meta.order - 2];
  const next = app.topics[meta.order];
  const s = meta.stats;

  return html`<article class="topic" style=${{ '--phase': phase.color }}>
    <header class="topic-hero">
      <div class="topic-hero__inner">
        <nav class="crumbs" aria-label="Breadcrumb">
          <a href="#/">Roadmap</a><${Icon} name="chevron-right" size=${13} />
          <span>Phase ${phase.index + 1} · ${phase.title}</span><${Icon} name="chevron-right" size=${13} />
          <span>Topic ${meta.order} of ${app.topics.length}</span>
        </nav>
        <h1>${meta.title}</h1>
        <div class="topic-hero__meta">
          <span class="pill"><span class="phase-dot"></span>${phase.title}</span>
          <span><${Icon} name="clock" size=${14} />${s.readMinutes} min read</span>
          <span><${Icon} name="list-tree" size=${14} />${s.sections} sections</span>
          ${s.codeBlocks > 0 && html`<span><${Icon} name="code" size=${14} />${fmtInt(s.codeBlocks)} code example${s.codeBlocks === 1 ? '' : 's'}</span>`}
          <${ProgressBadge} slug=${slug} />
        </div>
        <${TopicSummary} app=${app} meta=${meta} />
        <div class="topic-hero__bar">
          <nav class="tabs" role="tablist" aria-label="Topic views">
            ${TABS.map(
              (t) => html`<a key=${t.id} role="tab" class="tab" aria-selected=${activeTab === t.id} href=${topicHref(slug, t.id)}>
                <${Icon} name=${t.icon} size=${16} /> ${t.label}${t.badge && html`<span class="badge-new">${t.badge}</span>`}
              </a>`,
            )}
          </nav>
          ${activeTab === 'guide' && editorMode() && html`<${ReadingView} mode=${mode} onChange=${changeMode} />`}
        </div>
      </div>
    </header>
    ${guideMounted &&
    html`<div hidden=${activeTab !== 'guide'} role="tabpanel" aria-label="Study guide">
      <${GuideTab} app=${app} meta=${meta} state=${state} section=${target} active=${activeTab === 'guide'} mode=${mode} onModeChange=${changeMode} />
    </div>`}
    ${activeTab === 'visual' && html`<div role="tabpanel" aria-label="Visual explainers"><${VisualTab} meta=${meta} /></div>`}
    <div class="topic-body" style=${{ paddingTop: 0 }}><${Pager} prev=${prev} next=${next} /></div>
  </article>`;
}
