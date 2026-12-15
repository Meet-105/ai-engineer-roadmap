import { html, useEffect } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { useApp } from '../lib/app-context.js';
import { cx, fmtInt } from '../lib/util.js';
import { href, topicHref } from '../lib/router.js';
import { lastTopic, resetProgress, useProgress } from '../lib/progress.js';
import { SystemMap } from '../viz/system-map.js';
import { RoadmapGraph } from '../viz/roadmap-graph.js';

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const word = (n) => WORDS[n] || String(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function TopicCard({ t, phase, p }) {
  const status = p?.done ? 'Completed' : p?.read > 0.02 ? `${Math.round(p.read * 100)}% read` : null;
  return html`<a class=${cx('topic-card', p?.done && 'is-done')} href=${topicHref(t.slug)} style=${{ '--phase': phase.color }}>
    <div class="topic-card__top">
      <span class="topic-card__num">${t.order}</span>${phase.title}
      ${status && html`<span class=${cx('topic-card__status', p.done && 'is-done')}><${Icon} name=${p.done ? 'check-circle' : 'clock'} size=${13} />${status}</span>`}
    </div>
    <h4>${t.title}</h4>
    <div class="topic-card__subs">${t.promptTopics.slice(0, 6).map((x) => html`<span key=${x}>${x}</span>`)}${t.promptTopics.length > 6 && html`<span>+${t.promptTopics.length - 6} more</span>`}</div>
    <div class="topic-card__meta">
      <span><${Icon} name="clock" size=${13} />${t.stats.readMinutes} min</span>
      <span><${Icon} name="list-tree" size=${13} />${t.stats.sections} sections</span>
      ${t.stats.codeBlocks > 0 && html`<span><${Icon} name="code" size=${13} />${t.stats.codeBlocks}</span>`}
    </div>
    ${!p?.done && p?.read > 0.02 && html`<span class="topic-card__bar" aria-hidden="true"><span style=${{ width: `${Math.round(p.read * 100)}%` }}></span></span>`}
  </a>`;
}

function ExtraRow({ icon, kicker, title, text, link, cta, tone }) {
  return html`<a class="extra-row" href=${link} style=${{ '--phase': tone }}>
    <span class="extra-row__icon"><${Icon} name=${icon} size=${20} /></span>
    <span class="extra-row__text">
      <span class="extra-row__kicker">${kicker}</span>
      <strong>${title}</strong>
      <span>${text}</span>
    </span>
    <span class="extra-row__cta">${cta} <${Icon} name="arrow-right" size=${15} /></span>
  </a>`;
}

function Resume({ app, progress }) {
  const slug = lastTopic();
  const t = slug && app.bySlug[slug];
  const done = app.topics.filter((x) => progress.topics[x.slug]?.done).length;
  if (!t && !done) return null;
  const p = t ? progress.topics[t.slug] : null;
  const next = t && p?.done ? app.topics[t.order] : null;
  const target = next || t;
  const section = !next && p?.section ? p.section : undefined;
  return html`<div class="resume">
    <div class="resume__text">
      <span class="eyebrow"><${Icon} name="history" size=${14} /> Your progress</span>
      <p><strong>${done} of ${app.topics.length}</strong> topics completed${target ? html` · ${next ? 'up next' : 'last opened'}: <strong>${target.order}. ${target.title}</strong>` : ''}</p>
      <span class="resume__bar" aria-hidden="true"><span style=${{ width: `${(done / app.topics.length) * 100}%` }}></span></span>
    </div>
    <div class="resume__actions">
      ${target && html`<a class="btn btn--primary btn--sm" href=${topicHref(target.slug, 'guide', section)}><${Icon} name="play" size=${14} /> ${next ? 'Start next topic' : 'Continue reading'}</a>`}
      <button type="button" class="btn btn--sm btn--ghost" onClick=${() => window.confirm('Clear your reading progress on this device?') && resetProgress()}>Reset</button>
    </div>
  </div>`;
}

export function HomePage() {
  const app = useApp();
  const progress = useProgress();
  useEffect(() => {
    document.title = 'AI Engineer Roadmap 2.0 — 19 study guides with visual explainers';
  }, []);
  const shared = [...app.concepts].filter((c) => c.topics.length >= 5 && c.topics.length < app.topics.length).sort((a, b) => b.topics.length - a.topics.length || b.total - a.total).slice(0, 18);
  const first = app.topics[0];
  const last = app.phases[app.phases.length - 1];

  return html`<div>
    <section class="hero">
      <div class="hero__inner">
        <div>
          <span class="eyebrow"><${Icon} name="graduation-cap" size=${15} /> AI engineering, end to end</span>
          <h1>AI Engineer <span class="grad">Roadmap 2.0</span></h1>
          <p class="lead">
            ${app.topics.length} in-depth study guides, from tokens and attention to RAG, agents, MCP, evaluation, security, serving and
            production deployment, with interactive visuals that show how each concept works and how they all connect.
          </p>
          <div class="hero__ctas">
            <a class="btn btn--primary" href=${topicHref(first.slug)}><${Icon} name="play" size=${15} /> Start with ${first.title}</a>
            <a class="btn" href=${href('start')}><${Icon} name="graduation-cap" size=${15} /> New to LLM APIs? Start here</a>
            <button type="button" class="btn btn--ghost" onClick=${() => document.getElementById('system')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <${Icon} name="workflow" size=${15} /> See how it all fits
            </button>
          </div>
          <p class="source-note">
            <${Icon} name="info" size=${15} />
            <span>Each study guide is a shared ChatGPT conversation. A clean reading view tucks away personal notes and chat leftovers, and in ten guides it swaps enterprise-security examples for everyday ones; “Show original” brings back everything exactly as shared.</span>
          </p>
        </div>
        <div class="hero__stats">
          <div class="stat-card"><div class="stat-card__value">${app.topics.length}</div><div class="stat-card__label">study guides in ${app.phases.length} phases</div></div>
          <div class="stat-card"><div class="stat-card__value">${fmtInt(Math.round(app.totals.words / 1000))}k</div><div class="stat-card__label">words of explanation</div></div>
          <div class="stat-card"><div class="stat-card__value">${fmtInt(app.totals.codeBlocks)}</div><div class="stat-card__label">code examples</div></div>
          <div class="stat-card"><div class="stat-card__value">${app.relations.length}</div><div class="stat-card__label">links between topics</div></div>
        </div>
      </div>
    </section>

    <div class="page">
      <section class="section" id="system" style=${{ marginTop: '8px', scrollMarginTop: 'calc(var(--header-h) + 16px)' }}>
        <div class="section__head">
          <div>
            <span class="eyebrow"><${Icon} name="workflow" size=${14} /> The big picture</span>
            <h2 class="section__title">How every topic fits into one production AI system</h2>
            <p class="section__sub">Follow a single request from the user through guardrails, caches, agents, retrieval and model serving and back, or click a component to see which study guides explain it.</p>
          </div>
        </div>
        <${SystemMap} app=${app} />
      </section>

      <section class="section" id="path">
        <div class="section__head">
          <div>
            <span class="eyebrow"><${Icon} name="route" size=${14} /> Learning path</span>
            <h2 class="section__title">${cap(word(app.phases.length))} phases, ${word(app.topics.length)} guides</h2>
            <p class="section__sub">Work through the phases in order: each builds on the concepts before it. Your progress is saved in this browser.</p>
          </div>
          <a class="btn btn--sm" href=${href('map')}><${Icon} name="network" size=${14} /> Dependency graph</a>
        </div>
        <${Resume} app=${app} progress=${progress} />
        <div class="path">
          <${ExtraRow} icon="graduation-cap" kicker="Before Phase 1 · optional" title="Calling an LLM API"
            text="API keys, your first request, messages, tokens, cost, streaming and retries: the groundwork the guides assume."
            link=${href('start')} cta="Start here" tone=${app.phases[0].color} />
          ${app.phases.map((phase, i) => {
            const topics = app.topics.filter((t) => t.phase === phase.id);
            const done = topics.filter((t) => progress.topics[t.slug]?.done).length;
            return html`<div class="phase-row" key=${phase.id} style=${{ '--phase': phase.color }}>
              <div class="phase-row__head">
                <span class="pill"><span class="phase-dot"></span>Phase ${i + 1}</span>
                <h3>${phase.title}</h3>
                <p>${phase.summary}</p>
                ${done > 0 && html`<p class="phase-row__progress"><${Icon} name="check-circle" size=${13} /> ${done} of ${topics.length} completed</p>`}
              </div>
              <div class="phase-row__topics">
                ${topics.map((t) => html`<${TopicCard} key=${t.slug} t=${t} phase=${phase} p=${progress.topics[t.slug]} />`)}
              </div>
            </div>`;
          })}
          <${ExtraRow} icon="flag" kicker=${`After Phase ${app.phases.length} · capstone`} title="Build a production-ready knowledge assistant"
            text="One project with a milestone per phase that puts every topic to work, with acceptance checks you can tick off."
            link=${href('capstone')} cta="See the project" tone=${last.color} />
        </div>
      </section>

      <section class="section">
        <div class="section__head">
          <div>
            <span class="eyebrow"><${Icon} name="network" size=${14} /> Dependencies</span>
            <h2 class="section__title">How the topics build on each other</h2>
            <p class="section__sub">Hover a topic to trace its prerequisites and what it unlocks; open the full graph for the relationship behind every arrow.</p>
          </div>
          <a class="btn btn--sm" href=${href('map')}><${Icon} name="maximize" size=${14} /> Open the full graph</a>
        </div>
        <div class="graph-canvas graph-canvas--scroll">
          <div style=${{ minWidth: '980px' }}>
            <${RoadmapGraph} app=${app} onFocus=${(slug) => (location.hash = href('map', 'dependencies', slug).slice(1))} />
          </div>
        </div>
      </section>

      <section class="section">
        <div class="section__head">
          <div>
            <span class="eyebrow"><${Icon} name="waypoints" size=${14} /> Shared concepts</span>
            <h2 class="section__title">Concepts that tie the guides together</h2>
            <p class="section__sub">Detected in the study-guide text. Each appears in five or more guides; open one to see where it is discussed, or look terms up in the <a href=${href('glossary')}>glossary</a>.</p>
          </div>
          <a class="btn btn--sm" href=${href('map', 'concepts')}><${Icon} name="waypoints" size=${14} /> Open the concept map</a>
        </div>
        <div class="concept-cloud">
          ${shared.map((c) => html`<a key=${c.id} class="chip" href=${href('map', 'concepts', `c:${c.id}`)}>${c.label} <span class="muted">· ${c.topics.length} guides</span></a>`)}
        </div>
      </section>
    </div>
  </div>`;
}
