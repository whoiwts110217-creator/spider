// engine-actions.js -- a brick of the Engine: Steps that happen off the page: Python (shown to you first, always), tool and skill records, using and learning skills, and the Windows desktop through the helper.
// It snaps onto the Engine class in engine.js (Object.assign onto its prototype), so
// every method here works exactly as if it were written inside the class.

import * as R from './records.js';
import * as S from './skills.js';
import { clean, sha256hex } from './util.js';
import { def } from './settings.js';

export const Actions = {
  // ---------------------------------------------------------------- off the page: Python, tools, desktop
  async needHelper(what) {
    if (!this.helper) return `FAILED: Spider has no helper here, so it cannot ${what}.`;
    try { await this.helper.connect(); } catch (e) { /* reported below */ }
    if (this.helper.ready) return '';
    return `FAILED: the Spider helper is not set up on this PC, so Spider cannot ${what}. Do the task another way, or use ask_user to tell the user (they can set it up from Spider's panel: Helper).`;
  },

  // Before asking you: a saved script is shown to you exactly as it will run.
  async preparePython(action) {
    const miss = await this.needHelper('run Python');
    if (miss) return miss;
    if (action.skill && action.file && !String(action.code || '').trim()) {       // a script that came with a skill
      try {
        const sk = await S.getSkill(action.skill);
        if (!sk) return `FAILED: there is no skill "${action.skill}".`;
        const g = await this.helper.call('skills.read', { key: sk.folderKey || sk.key, file: action.file }, 10000);
        action.code = g.text;
        action.name = action.name && action.name !== 'script' ? action.name : `${sk.key}_${String(action.file).replace(/\.py$/i, '')}`;
      } catch (e) { return `FAILED: ${e.message}`; }
      return '';
    }
    if (action.script && !String(action.code || '').trim()) {
      try {
        const g = await this.helper.call('scripts.get', { name: action.script }, 10000);
        action.shownCode = g.code;
        action.version = g.version;
        action.sha = (await sha256hex(g.code)).slice(0, 16);
      } catch (e) { return `FAILED: ${e.message}. Use {"action":"scripts"} to see the saved scripts.`; }
    }
    return '';
  },

  async runPython(ctx, action) {
    const token = 'py-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const timeout = Math.max(1, Math.min(def('pyTimeout').max, Number(this.settings.pyTimeout) || 300));       // Settings, Python
    const outChars = Math.max(500, Math.min(500000, Number(this.settings.pyOutputChars) || 8000));
    this.pyToken = token;
    let r;
    try {
      r = await this.helper.call('python.run', {
        code: action.shownCode ? '' : action.code, script: action.shownCode ? action.script : '', version: action.version,
        sha: this.settings.scriptFingerprint === false ? '' : action.sha,       // Settings, Security checks: saved script must be the approved version
        max_args: this.settings.pyMaxArgs == null ? 20 : Number(this.settings.pyMaxArgs), max_files: Number(this.settings.pyFilesListed) || 50,
        name: action.name, purpose: action.purpose || action.why || '', args: action.args || [], expect: action.expect || '',
        keep: !!action.keep, tool: action.tool || '', task: this.tid, token, timeout, out_chars: outChars,
      }, (timeout + 30) * 1000);
    } finally { this.pyToken = null; }
    this.check();
    const ok = r.exit_code === 0 && !r.timed_out && !r.stopped;
    for (const f of r.files || []) ctx.made.push(`${f.name} (${r.run})`);
    if (action.tool) {
      await R.toolEvidence(action.tool, { kind: r.passed ? 'passed' : (ok ? 'ran' : 'failed'), task: this.tid, run: r.run,
        text: r.passed ? `expected "${r.expect}" found` : (ok ? 'ran, not checked' : `exit ${r.exit_code}`), script: r.kept ? r.kept.name : undefined }, this.helper);
    }
    ctx.silkNote = `PYTHON ${r.run} name=${r.name}${r.from_script ? ' saved=v' + r.version : ''} exit=${r.timed_out ? 'timeout' : r.exit_code}` +
      ` check=${r.passed === true ? 'passed' : r.passed === false ? 'failed' : 'none'}${r.kept ? ` kept=${r.kept.name}_v${r.kept.version}` : ''}` +
      `${action.tool ? ' tool=' + R.toolKey(action.tool) : ''} code=${r.code_sha} files=${(r.files || []).length} (${r.seconds}s)`;
    R.emit('record', { kind: 'run', run: r.run });
    const cut = (t, n) => (t.length > n ? '...' + t.slice(-n) : t);
    const L = [`${ok ? '' : 'FAILED: '}PYTHON RUN ${r.run} ("${r.name}"${r.from_script ? `, saved script v${r.version}` : ''}): ` +
      (r.timed_out ? `stopped after ${r.seconds}s because it ran too long` : r.stopped ? 'stopped by the user' : `finished, exit code ${r.exit_code}, ${r.seconds}s`) + '.'];
    L.push(r.expect ? `CHECK: EXPECTED "${r.expect}": ${r.passed ? 'FOUND (passed)' : 'NOT FOUND (failed)'}` : 'CHECK: no "expect" was given, so only the exit code says it worked.');
    L.push('OUTPUT:', String(r.stdout || '').trim() ? cut(r.stdout.trim(), Math.max(500, Math.round(outChars * 0.6))) : '(nothing printed)');
    if (String(r.stderr || '').trim()) L.push('ERRORS:', cut(r.stderr.trim(), Math.max(300, Math.round(outChars * 0.35))));
    if ((r.files || []).length) L.push(`FILES IT MADE (in ${r.run_dir}): ` + r.files.map((f) => `${f.name} (${f.size} bytes)`).join(', '));
    if (r.kept) L.push(`SAVED: reusable script "${r.kept.name}" v${r.kept.version}${r.kept.verified ? ' (its check passed)' : ''}.`);
    else if (action.keep) L.push('NOT SAVED: only a run that worked is kept.');
    return L.join('\n');
  },

  // Evidence from real use on this PC (pieces the self-test can't safely try).
  realUse(block, detail) {
    R.addEvidence(R.envFrom(this.helper && this.helper.info, this.settings.labRun), [{ block, test: 'real use', pass: true, detail }]).catch(() => {});
  },

  async actOff(ctx, action) {
    const a = action.action;
    if (a === 'remember_tool') {
      const { rec, created } = await R.rememberTool(action, this.tid, this.helper);
      const stage = R.toolStage(rec);
      ctx.silkNote = `TOOL ${created ? 'noted' : 'updated'} ${rec.key} stage=${stage}${rec.source ? ' source=' + clean(rec.source, 120) : ''}`;
      return `Tool "${rec.name}" ${created ? 'saved' : 'updated'} (stage: ${stage}).` +
        (!rec.purpose || !rec.invocation ? ' Add "purpose" and "invocation" once you know what it does and how it is run.' : ' Use check_tool to see if it can run on this PC.');
    }
    if (a === 'tools') {
      const tools = Object.values(await R.loadTools());
      if (!tools.length) return 'Spider has no tool records yet. Use remember_tool when you find one.';
      return 'Tools Spider knows:\n' + tools.slice(0, Number(this.settings.listItems) || 30).map((t, i) => `${i + 1}. ${t.name} [${R.toolStage(t)}] ${t.type || ''} - ${t.purpose || '?'}${t.invocation ? ' | how: ' + t.invocation : ''}${t.source ? ' | ' + t.source : ''}`).join('\n');
    }
    if (a === 'use_skill') {
      const sk = await S.getSkill(action.name);
      if (!sk) return `FAILED: Spider has no skill called "${action.name}". The skills that may fit are listed in my first message.`;
      ctx.usedSkills.add(sk.key);
      ctx.silkNote = `SKILL used ${sk.key}`;
      return `SKILL "${sk.name}" (${S.stageOf(sk)}, worked ${sk.wins || 0} time(s)): ${sk.description}\nINSTRUCTIONS:\n${String(sk.instructions || '').slice(0, Number(this.settings.skillChars) || 6000)}` +
        (sk.files && sk.files.length ? `\nFILES IN THE SKILL: ${sk.files.join(', ')} (run a .py one with {"action":"python","skill":"${sk.key}","file":"name.py"})` : '') +
        (sk.recipe ? `\nIt has ${sk.recipe.steps.length} saved steps: {"action":"replay","skill":"${sk.key}"} repeats them from ${sk.recipe.startUrl || 'its start page'}.` : '') +
        await this.snapsOf(sk);
    }
    if (a === 'replay') {
      const sk = await S.getSkill(action.name);
      if (!sk || !sk.recipe) return `FAILED: "${action.name}" has no saved steps to replay.`;
      this.startRecipe(ctx, sk, 'Asked to replay');
      return `Replaying the ${sk.recipe.steps.length} saved steps of "${sk.name}" now (each step is checked; if one does not fit, you take over).`;
    }
    if (a === 'save_skill') {
      if (!action.name || !action.instructions) return 'FAILED: save_skill needs "name" and "instructions".';
      const { rec, created } = await S.addSkill({ name: action.name, description: action.description, instructions: action.instructions, kind: 'written', source: 'written in ' + this.tid, task: this.tid }, this.helper);
      ctx.silkNote = `SKILL written ${rec.key}`;
      return `Skill "${rec.name}" ${created ? 'saved' : 'updated'} (${S.stageOf(rec)}). It will be offered when a task fits.`;
    }
    if (a === 'learn_skill') {
      if (!action.url) {                                  // no link given: the page Spider is on (a GitHub repo?)
        const here = await this.work.info().catch(() => ({ url: '' }));
        if (S.repoOf(here.url)) action.url = here.url;
      }
      if (action.url && S.repoOf(action.url)) {          // a GitHub repo or folder: every skill in it
        const got = await S.addRepo(action.url, this.helper, { kind: 'found', task: this.tid, maxSkills: this.settings.repoMaxSkills,
          maxFiles: this.settings.repoFilesPerSkill, maxBytes: this.settings.repoFileBytes }).catch(() => null);
        if (got && got.recs.length) {
          ctx.silkNote = `SKILL repo ${got.repo} skills=${got.recs.length}`;
          const py = got.recs.reduce((n, r) => n + r.scripts.length, 0);
          return `Added ${got.recs.length} skill(s) from ${got.repo}: ${got.recs.map((r) => r.key).join(', ')}${got.more ? ` (and ${got.more} more not added)` : ''}.` +
            (py ? ` ${py} Python file(s) came with them (they run through the Python card).` : '') + ' Use them with use_skill.';
        }
      }
      let text = '', src = action.url;
      if (action.url) ({ text, url: src } = await S.fetchSkillText(action.url));
      else {
        const info = await this.work.info().catch(() => ({ url: '' }));
        src = info.url;
        try { ({ text, url: src } = await S.fetchSkillText(info.url)); } catch (e) { text = String((await this.work.dom('body').catch(() => '')) || ''); }
      }
      const p = S.parseSkillMd(text);
      if (!p.name || p.body.length < 30) return 'FAILED: that is not a skill (no name and instructions found). Give the address of a SKILL.md.';
      const { rec, created } = await S.addSkill({ text, kind: 'found', source: src, task: this.tid }, this.helper);
      ctx.silkNote = `SKILL found ${rec.key} source=${clean(src, 120)}`;
      return `Skill "${rec.name}" ${created ? 'learned' : 'updated'} from ${src} (${S.stageOf(rec)}): ${rec.description.slice(0, 150)}. Use it with use_skill.`;
    }
    const what = { python: 'run Python', scripts: 'see saved scripts', files: 'see its files', check_tool: 'check what is installed' }[a] || 'use the Windows desktop';
    const miss = await this.needHelper(what);
    if (miss) return miss;
    const H = this.helper;
    switch (a) {
      case 'python': return this.runPython(ctx, action);
      case 'scripts': {
        const list = (await H.call('scripts.list', {}, 10000)).scripts || [];
        if (!list.length) return 'No saved scripts yet. A python run with "keep":true that works is saved.';
        return 'Saved Python scripts:\n' + list.slice(0, Number(this.settings.listItems) || 30).map((x, i) => `${i + 1}. ${x.name} v${x.versions.length} - ${x.purpose || '?'} (${x.passes || 0} good runs, ${x.fails || 0} failed)`).join('\n');
      }
      case 'files': {
        const r = await H.call('files.list', { max: Number(this.settings.filesListed) || 200 }, 10000);
        if (!r.files.length) return `There are no files in Spider's folder yet (${r.folder}). If the task needs files, use ask_user to ask the user to put them there.`;
        return `Files the user gave Spider (folder ${r.folder}):\n` + r.files.slice(0, 60).map((f) => `- ${f.name} (${f.size} bytes, changed ${f.modified})`).join('\n');
      }
      case 'check_tool': {
        const tools = await R.loadTools();
        const rec = tools[R.toolKey(action.name)];
        if (!rec) return `FAILED: there is no tool called "${action.name}". Use remember_tool first.`;
        const q = rec.requirements || { python: [], commands: [] };
        const r = await H.call('requirements.check', { python_modules: q.python || [], commands: q.commands || [] }, 20000);
        const missing = Object.entries(r.python_modules).filter(([, v]) => !v.found).map(([k]) => `${k} (Python module)`)
          .concat(Object.entries(r.commands).filter(([, v]) => !v).map(([k]) => `${k} (program)`));
        const have = Object.keys(r.python_modules).concat(Object.keys(r.commands));
        await R.toolEvidence(rec.name, { kind: missing.length ? 'missing' : 'available', task: this.tid, text: missing.length ? 'missing ' + missing.join(', ') : 'all found' }, H);
        ctx.silkNote = `TOOL checked ${rec.key} ${missing.length ? 'missing=' + missing.length : 'available'}`;
        return missing.length ? `${rec.name}: MISSING ${missing.join(', ')}. Ask the user before installing anything.`
          : `${rec.name}: AVAILABLE (everything it lists is installed${have.length ? ': ' + have.join(', ') : ''}; Python ${r.python}).`;
      }
      case 'clicker_status': {
        const r = await H.call('clicker.status', {}, 15000);
        return 'Auto Clicker status: ' + JSON.stringify(r);
      }
      case 'clicker_preset': {
        const st = this.settings;
        const r = await H.call('clicker.preset', { name: action.name, window: action.window, steps: action.steps,
          max_rows: st.clickerMaxRows, max_timing_ms: st.clickerMaxTimingMs, max_secs: st.clickerMaxSecs, replace: st.clickerReplacePresets === true,
          any_key: st.clickerAnyKey === true }, 45000);
        return 'Validated preset (not started): ' + JSON.stringify(r);
      }
      case 'clicker_run': {
        this.clickerRunning = true;
        try {
          const st = this.settings;
          const secs = Math.max(1, Math.min(def('clickerMaxSecs').max, Number(st.clickerMaxSecs) || 30));
          const r = await H.call('clicker.run', { name: action.name, live: action.live, max_rows: st.clickerMaxRows, max_timing_ms: st.clickerMaxTimingMs,
            max_secs: secs, watch_window: st.clickerWatchWindow !== false, same_program: st.clickerSameProgram !== false,
            any_key: st.clickerAnyKey === true }, (secs + 45) * 1000);
          return (r.error ? 'FAILED: ' : 'Clicker run returned; verify game state: ') + JSON.stringify(r);
        } finally { this.clickerRunning = false; }
      }
      case 'clicker_stop': {
        const r = await H.call('clicker.stop', {}, 15000);
        return 'Clicker stop requested: ' + JSON.stringify(r);
      }
      case 'windows': {
        const w = (await H.call('desktop.windows', {}, 15000)).windows || [];
        if (!w.length) return 'Windows on this PC: none with a title are open.';
        return 'Windows on this PC (front first):\n' + w.slice(0, Number(this.settings.listItems) || 30).map((x, i) => `${i + 1}. "${x.title}" (${x.program || x.class})${x.front ? ' [in front]' : ''}` +
          `${x.minimized ? ' [minimized]' : ''} at ${x.rect.x},${x.rect.y} size ${x.rect.w}x${x.rect.h}`).join('\n');
      }
      case 'window_text': {
        const r = await H.call('desktop.text', { window: action.window, limit: Number(this.settings.windowTextChars) || 4000 }, 15000);
        if (r.controls > 0) this.realUse('DK-READ', `read ${r.controls} part(s) of "${r.title}" in ${this.tid}`);
        return `Window "${r.title}" shows (${r.controls} parts):\n${r.text || '(no readable text: many modern apps do not share it)'}`;
      }
      case 'focus_window': {
        const r = await H.call('desktop.focus', { window: action.window }, 15000);
        return r.front ? `"${r.title}" is now in front.` : `FAILED: Windows would not bring "${r.title}" to the front.`;
      }
      case 'open_app': {
        const r = await H.call('desktop.open', { target: action.target }, 20000);
        if (r.new_windows.length) this.realUse('DK-OPEN', `opened ${action.target}: new window "${r.new_windows[0].title}" (${this.tid})`);
        return r.new_windows.length ? `Opened ${action.target}. New window: ${r.new_windows.map((w) => `"${w.title}"`).join(', ')}.`
          : `Opened ${action.target}, but no new window appeared yet (it may still be starting, or it used a window that was already open).`;
      }
      case 'desktop_type':
      case 'desktop_key': {
        if (!action.window) return 'FAILED: say which window ("window":"part of its title"), so Spider can bring it to the front first.';
        if (a === 'desktop_type') {
          await H.call('desktop.type', { window: action.window, text: action.text, enter: action.enter }, 30000);
          return `Typed "${action.text.slice(0, 60)}" into "${action.window}"${action.enter ? ' and pressed Enter' : ''}.`;
        }
        const r = await H.call('desktop.key', { window: action.window, key: action.key }, 15000);
        return `Pressed ${r.pressed} in "${action.window}".`;
      }
      case 'desktop_controls': {
        if (!action.window) return 'FAILED: say which window ("window":"part of its title").';
        const r = await H.call('desktop.controls', { window: action.window, limit: Number(this.settings.windowControls) || 300 }, 150000);
        ctx.desk = { window: action.window, hwnd: r.hwnd, controls: r.controls };
        if (!r.controls.length) return `"${r.title}" shares no controls with Windows (some apps don't). Use desktop_look or desktop_read instead.`;
        return `Controls of "${r.title}" (${r.controls.length}):\n` + r.controls.map((c) => `[${c.n}] ${c.type} "${String(c.name || '').slice(0, 60)}"` +
          (c.pw ? ((this.settings.secretsTyping || 'never') === 'never' ? ' (password box - Spider does not fill these: your setting)' : ' (password box)') : (c.value ? ` value="${String(c.value).slice(0, 40)}"` : '')) + (c.enabled ? '' : ' (disabled)')).join('\n');
      }
      case 'desktop_use': {
        if (!action.window || !Number.isFinite(action.n)) return 'FAILED: desktop_use needs "window" and the control number "n" from desktop_controls.';
        const r = await H.call('desktop.use', { window: action.window, n: action.n, do: action.do, text: action.text,
          allow_secret: (this.settings.secretsTyping || 'never') !== 'never' }, 90000);
        return action.do === 'set' ? `Filled [${r.n}] ${r.type} "${r.name}" (${r.how})${r.value != null ? `; it now holds "${String(r.value).slice(0, 60)}"` : ''}.`
          : `${action.do === 'focus' ? 'Went to' : 'Pressed'} [${r.n}] ${r.type} "${r.name}" (${r.how}).`;
      }
      case 'desktop_look': {
        const r = await H.call('desktop.shot', { window: action.window || '', b64: true }, 60000);
        ctx.image = { path: r.path, b64: r.b64 || '', mime: 'image/png', name: r.path.split(/[\\/]/).pop() };
        ctx.silkNote = `DESKTOP LOOK ${r.w}x${r.h}`;
        return `Screenshot of ${action.window ? '"' + action.window + '"' : 'the screen'} taken (${r.w}x${r.h}, top-left corner at ${r.x},${r.y}). It goes with my next message.`;
      }
      case 'desktop_read': {
        const r = await H.call('desktop.ocr', { window: action.window || '' }, 150000);
        return `Text Windows recognised in ${action.window ? '"' + action.window + '"' : 'the screen'} (screen position, then text):\n` +
          (r.lines.length ? r.lines.slice(0, Number(this.settings.ocrLines) || 120).map((l) => `(${l.x},${l.y}) ${l.text}`).join('\n') : '(no text found)');
      }
      case 'desktop_click': {
        if (!Number.isFinite(action.x) || !Number.isFinite(action.y)) return 'FAILED: desktop_click needs numbers "x" and "y" (screen pixels; windows lists where each window is).';
        await H.call('desktop.click', { x: action.x, y: action.y }, 15000);
        return `Clicked the screen at ${action.x}, ${action.y}.`;
      }
      default: return `FAILED: Spider doesn't know the action "${a}"`;
    }
  },
};
