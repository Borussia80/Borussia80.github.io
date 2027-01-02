/* quebec — comportamento mínimo dos componentes (v3.0). Sem dependências. Carregar com defer, depois de bundle.css.
   v1.2: ano do rodapé ([data-qb-year]) e a API window.QB (status, drop, copy) para as páginas de ferramenta.
   v1.3: janela de busca de ferramentas e tarefas ([data-qb-open], [data-qb-launch]). */
(function () {
  'use strict';
  /* Tema: preferência salva (qb-theme = light | dark) ou a do sistema. */
  var KEY = 'qb-theme', root = document.documentElement, mq = window.matchMedia('(prefers-color-scheme: dark)');
  function savedTheme() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function applyTheme() {
    var s = savedTheme();
    var now = s === 'light' || s === 'dark' ? s : (mq.matches ? 'dark' : 'light');
    root.setAttribute('data-theme', now);
    document.querySelectorAll('[data-qb-theme-toggle]').forEach(function (b) { b.setAttribute('aria-label', now === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'); });
    var cur = s === 'light' || s === 'dark' ? s : 'system';
    document.querySelectorAll('[data-qb-theme-set]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-qb-theme-set') === cur)); });
  }
  mq.addEventListener ? mq.addEventListener('change', applyTheme) : mq.addListener(applyTheme);
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-qb-theme-set], [data-qb-theme-toggle]'); if (!b) return;
    var v = b.getAttribute('data-qb-theme-set') || (root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    try { v === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, v); } catch (err) {}
    applyTheme();
  });

  /* Menu no celular: botão .qb-menu-btn com aria-controls apontando para .qb-mobile-nav. */
  function setMenu(btn, open) {
    var panel = document.getElementById(btn.getAttribute('aria-controls')); if (!panel) return;
    btn.setAttribute('aria-expanded', String(open)); panel.hidden = !open;
    if (open) { var first = panel.querySelector('a, button'); if (first) first.focus(); }
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.qb-menu-btn');
    if (btn) { setMenu(btn, btn.getAttribute('aria-expanded') !== 'true'); return; }
    document.querySelectorAll('.qb-menu-btn[aria-expanded="true"]').forEach(function (b) {
      var p = document.getElementById(b.getAttribute('aria-controls'));
      /* Fecha ao tocar fora ou ao escolher um item; trocar o tema mantém o menu aberto. */
      if (p && (!p.contains(e.target) || e.target.closest('a'))) setMenu(b, false);
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') document.querySelectorAll('.qb-menu-btn[aria-expanded="true"]').forEach(function (b) { setMenu(b, false); b.focus(); });
  });

  /* Catálogo: [data-qb-catalog] com campo [data-qb-search], chips [data-qb-filter], itens [data-qb-item data-category data-search],
     estado vazio [data-qb-empty] (com [data-qb-query] e botão [data-qb-clear]) e contagem anunciada em [data-qb-status]. */
  function norm(t) { return (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  /* Palavras que não ajudam a achar nada: "quero juntar dois PDFs" vira "juntar pdfs". */
  var SKIP = ' a o as os um uma uns umas de do da dos das em no na nos nas ao para pra pro por com e ou que so eu meu minha meus minhas quero queria preciso gostaria como posso fazer dois duas tres varios varias arquivo arquivos ';
  function split(t) { return norm(t).split(/[^a-z0-9]+/).filter(Boolean); }
  function terms(t) {
    var all = split(t), w = all.filter(function (x) { return SKIP.indexOf(' ' + x + ' ') < 0 && !/^\d+$/.test(x); });
    return w.length ? w : all;
  }
  /* Uma letra trocada, a mais, a menos ou fora de ordem. */
  function near(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0; while (a[i] && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  /* Posição da palavra w na lista hay, ou -1. Aceita começo de palavra e plural; com typo, também um erro de digitação. */
  function find(hay, w, typo) {
    var root = w.length > 3 ? w.replace(/s$/, '') : w;
    for (var i = 0; i < hay.length; i++) if (hay[i].indexOf(root) === 0 || (typo && w.length > 3 && (near(w, hay[i]) || near(w, hay[i].slice(0, w.length))))) return i;
    return -1;
  }
  /* Todos os termos que a janela de busca conhece para uma ferramenta, incluindo os das tarefas dela. */
  function known(href) {
    return Array.prototype.reduce.call(document.querySelectorAll('[data-qb-launch] .qb-go-list a'), function (all, a) {
      return a.getAttribute('href').split('#')[0] === href ? all.concat(split(a.querySelector('b').textContent), split(a.getAttribute('data-search'))) : all;
    }, []);
  }
  function initCatalog(cat) {
    var input = cat.querySelector('[data-qb-search]'), chips = cat.querySelectorAll('[data-qb-filter]'),
        items = cat.querySelectorAll('[data-qb-item]'), empty = cat.querySelector('[data-qb-empty]'),
        status = cat.querySelector('[data-qb-status]'), active = 'todas', first = null;
    function run() {
      var q = norm(input ? input.value.trim() : ''), words = terms(q), n = 0;
      function filter(typo) {
        n = 0;
        items.forEach(function (it) {
          var hay = it._qbTerms = it._qbTerms || split(it.getAttribute('data-search')).concat(known(it.querySelector('a').getAttribute('href')), split(it.querySelector('b').textContent));
          var ok = (active === 'todas' || it.getAttribute('data-category') === active) &&
                   (!q || norm(it.getAttribute('data-search') || it.textContent).indexOf(q) > -1 || (words.length > 0 && words.every(function (w) { return find(hay, w, typo) > -1; })));
          it.hidden = !ok; if (ok) n++;
        });
      }
      filter(false); if (!n) filter(true);
      /* As tarefas que combinam ficam marcadas; Enter abre a primeira, ou a ferramenta. */
      first = null;
      items.forEach(function (it) {
        it.querySelectorAll('.cat-tarefas a').forEach(function (a) {
          var hit = !it.hidden && words.length > 0 && words.every(function (w) { return find(split(a.textContent).concat(split(a.getAttribute('data-search'))), w, false) > -1; });
          a.classList.toggle('is-hit', hit); if (hit && !first) first = a;
        });
      });
      if (q && !first) first = Array.prototype.filter.call(items, function (it) { return !it.hidden; }).map(function (it) { return it.querySelector('a'); })[0];
      if (empty) { empty.hidden = n > 0; var qq = empty.querySelector('[data-qb-query]'); if (qq) qq.textContent = input ? input.value.trim() : ''; }
      if (status) status.textContent = n === 0 ? 'Nenhuma ferramenta encontrada' : n === 1 ? '1 ferramenta encontrada' : n + ' ferramentas encontradas';
    }
    function select(key) { active = key; chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-qb-filter') === key)); }); run(); }
    chips.forEach(function (c) { c.addEventListener('click', function () { select(c.getAttribute('data-qb-filter')); }); });
    if (input) input.addEventListener('input', run);
    if (input) input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && first && !e.isComposing) { e.preventDefault(); first.click(); } });
    cat.querySelectorAll('[data-qb-clear]').forEach(function (b) { b.addEventListener('click', function () { if (input) input.value = ''; select('todas'); if (input) input.focus(); }); });
    run();
  }

  /* Janela de busca: [data-qb-open] abre <dialog data-qb-launch>. Sem texto, mostra as ferramentas; com texto, também as
     tarefas ([data-qb-task]), que abrem direto no ponto certo. Itens e sinônimos vêm de _partials/busca.json.
     Regra de abertura: a busca usa sempre a mesma aba, como qualquer link do site. Para outra aba, valem os gestos do
     navegador (Ctrl ou Cmd + clique, botão do meio). Quem tem trabalho a perder avisa com beforeunload (ver pdf/app.js). */
  function initLaunch(d) {
    var input = d.querySelector('[data-qb-go]'), none = d.querySelector('[data-qb-none]'), status = d.querySelector('[data-qb-go-status]'), list = d.querySelector('.qb-go-list');
    var items = Array.prototype.map.call(list.querySelectorAll('a'), function (a, i) {
      return { a: a, li: a.parentNode, i: i, task: a.hasAttribute('data-qb-task'), name: split(a.querySelector('b').textContent), terms: split(a.getAttribute('data-search')) };
    });
    var view = d.querySelector('[data-qb-tela]'), pick = null; /* pick: o que o Enter abre */
    function shown() { return Array.prototype.filter.call(list.querySelectorAll('a'), function (a) { return !a.parentNode.hidden; }); }
    function match(words, typo) {
      return items.filter(function (it) {
        if (!words.length) return !it.task;
        if (!words.every(function (w) { return find(it.name.concat(it.terms), w, typo) > -1; })) return false;
        /* Ordem: nome com todas as palavras, tarefa direta, ferramenta. No empate, a mesma ordem digitada vem antes:
           "pdf para jpg" não é "jpg para pdf". */
        var at = function (hay) { return words.map(function (w) { return find(hay, w, typo); }); },
            all = function (p) { return p.every(function (n) { return n > -1; }); },
            inOrder = function (p) { return all(p) && p.every(function (n, k) { return !k || n >= p[k - 1]; }); },
            n = at(it.name), t = at(it.terms);
        it.rank = (all(n) ? 0 : it.task ? 2 : 4) + (inOrder(n) || inOrder(t) ? 0 : 1);
        return true;
      });
    }
    function run() {
      var words = input.value.trim() ? terms(input.value) : [], hits = match(words, false);
      if (words.length && !hits.length) hits = match(words, true);
      if (words.length) hits.sort(function (a, b) { return a.rank - b.rank || a.i - b.i; });
      items.forEach(function (it) { it.li.hidden = true; it.li.classList.remove('is-hit'); });
      hits.concat(items.filter(function (it) { return hits.indexOf(it) < 0; })).forEach(function (it, n) { if (n < hits.length) it.li.hidden = false; list.appendChild(it.li); });
      if (words.length && hits[0]) hits[0].li.classList.add('is-hit');
      none.hidden = hits.length > 0;
      d.classList.toggle('is-none', !hits.length);
      d.querySelector('[data-qb-none-q]').textContent = input.value.trim();
      pick = words.length && hits[0] ? hits[0].a : null; show(pick);
      status.textContent = !hits.length ? 'Nenhum resultado' : (hits.length === 1 ? '1 resultado' : hits.length + ' resultados') + (words.length ? '. Enter abre ' + hits[0].a.querySelector('b').textContent : '');
    }
    /* Ao lado da lista, uma imagem real da ferramenta que vai abrir. Sem nada escolhido ou sem resultado, exemplos do que escrever. */
    function show(a) {
      view.hidden = !a; d.querySelector('[data-qb-dica]').hidden = !!a; d.classList.toggle('is-idle', !a);
      if (!a) return;
      var k = a.getAttribute('data-view') || a.getAttribute('href').split('#')[0], name = a.querySelector('b').textContent, desc = a.querySelector('small').textContent;
      view.querySelectorAll('img').forEach(function (i) { i.hidden = i.getAttribute('data-view') !== k; });
      view.querySelector('[data-view-name]').textContent = name; view.querySelector('[data-view-desc]').textContent = desc;
    }
    function at() { var f = document.activeElement; return list.contains(f) ? f : pick; }
    function write(t) { input.value = t; run(); input.focus(); }
    input.addEventListener('input', run);
    input.addEventListener('focus', function () { show(pick); });
    list.addEventListener('focusin', function (e) { show(e.target.closest('a')); });
    /* Só quando o ponteiro anda: a lista que muda sob ele, parado, não troca a imagem do item que o Enter abre. */
    var last = '';
    list.addEventListener('mousemove', function (e) { var a = e.target.closest('a'), xy = e.clientX + ',' + e.clientY; if (a && xy !== last) show(a); last = xy; });
    list.addEventListener('mouseleave', function () { show(at()); });
    d.addEventListener('keydown', function (e) {
      var v = shown(), i = v.indexOf(document.activeElement), on = document.activeElement === input, to = null;
      /* Esc fecha de primeira: sem isto, o campo de busca só limparia o texto. */
      if (e.key === 'Escape') { e.preventDefault(); d.close(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === 'Enter' && on && input.value.trim() && v[0]) { e.preventDefault(); v[0].click(); }
      else if (e.key === 'ArrowDown' && (on || i > -1)) to = v[Math.min(i + 1, v.length - 1)];
      else if (e.key === 'ArrowUp' && i > -1) to = i ? v[i - 1] : input;
      else if (e.key === 'End' && i > -1) to = v[v.length - 1];
      else if (e.key === 'Home' && i > -1) to = v[0];
      /* Letra ou Backspace com o foco na lista: continua a busca de onde parou. */
      else if (i > -1 && (e.key === 'Backspace' || (e.key.length === 1 && e.key !== ' '))) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
      if (to) { e.preventDefault(); to.focus(); }
    });
    d.addEventListener('click', function (e) {
      var a = e.target.closest('.qb-go-list a');
      if (a && !(e.ctrlKey || e.metaKey || e.shiftKey)) {
        d.close();
        /* A mesma tarefa de novo: o endereço não muda, então a página é avisada aqui. */
        if (a.hash && a.href === location.href) { e.preventDefault(); window.dispatchEvent(new HashChangeEvent('hashchange')); }
      } else if (e.target.closest('[data-qb-ex]')) write(e.target.closest('[data-qb-ex]').textContent);
      else if (e.target.closest('[data-qb-reset]')) write('');
      else if (e.target === d || e.target.closest('[data-qb-close]')) d.close();
    });
    d._qbReset = function () { input.value = ''; run(); };
    run();
  }
  /* soft: abertura por clique ou toque, com transição. Pelo teclado, a janela aparece de uma vez. */
  function openLaunch(soft) {
    var d = document.querySelector('[data-qb-launch]');
    if (!d || !d.showModal) return false;
    if (d.open) return true;
    document.querySelectorAll('.qb-menu-btn[aria-expanded="true"]').forEach(function (b) { setMenu(b, false); });
    d._qbReset(); d.classList.toggle('is-soft', soft); d.showModal(); fit(); d.querySelector('[data-qb-go]').focus();
    return true;
  }
  /* Teclado virtual: a lista usa só a área visível. */
  function fit() { var d = document.querySelector('[data-qb-launch][open]'), v = window.visualViewport; if (d && v && v.scale < 1.01) d.style.setProperty('--qb-vh', Math.round(v.height) + 'px'); }
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
  document.addEventListener('click', function (e) {
    var o = e.target.closest('[data-qb-open]');
    if (o && !(e.metaKey || e.ctrlKey || e.shiftKey) && openLaunch(e.detail > 0)) e.preventDefault();
  });
  /* "/" vai ao campo do catálogo, quando a página tem um, ou abre a janela. Ctrl+K abre a janela em qualquer lugar. */
  document.addEventListener('keydown', function (e) {
    var t = document.activeElement, k = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k';
    if (k) { if (openLaunch(false)) e.preventDefault(); return; }
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
    var s = document.querySelector('[data-qb-search]');
    if (s) { e.preventDefault(); s.focus(); } else if (openLaunch(false)) e.preventDefault();
  });

  /* Área de arquivos: marca .is-over enquanto um arquivo é arrastado sobre .qb-drop. O processamento é da ferramenta. */
  document.addEventListener('dragenter', function (e) { var d = e.target.closest && e.target.closest('.qb-drop'); if (d) d.classList.add('is-over'); });
  document.addEventListener('dragleave', function (e) { var d = e.target.closest && e.target.closest('.qb-drop'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('is-over'); });
  document.addEventListener('drop', function (e) { var d = e.target.closest && e.target.closest('.qb-drop'); if (d) d.classList.remove('is-over'); });

  /* ---------- API para páginas de ferramenta: window.QB ---------- */
  var QB = window.QB = window.QB || {};

  /* Mensagem em .qb-status (role="status"). kind: 'error' | 'ok' | omitido. */
  QB.status = function (el, message, kind) {
    if (typeof el === 'string') el = document.getElementById(el);
    if (!el) return;
    el.textContent = message || '';
    el.classList.toggle('is-error', kind === 'error');
    el.classList.toggle('is-ok', kind === 'ok');
  };

  function fmtBytes(n) { return n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1).replace('.', ',') + ' MB' : Math.ceil(n / 1024) + ' KB'; }
  function accepts(file, accept) {
    if (!accept) return true;
    var name = file.name.toLowerCase(), type = (file.type || '').toLowerCase();
    return accept.split(',').some(function (a) {
      a = a.trim().toLowerCase(); if (!a) return false;
      if (a.charAt(0) === '.') return name.slice(-a.length) === a;
      if (a.slice(-2) === '/*') return type.indexOf(a.slice(0, -1)) === 0;
      return type === a;
    });
  }

  /* Área de arquivos .qb-drop com <input type="file"> dentro.
     O input cobre a área toda, então clicar ou soltar arquivos usa o seletor nativo; aqui só validamos e entregamos.
     opts: { onFiles(files), maxBytes, maxFiles, status (elemento ou id de .qb-status) }. O filtro de tipo vem do atributo accept. */
  QB.drop = function (el, opts) {
    if (typeof el === 'string') el = document.getElementById(el);
    opts = opts || {};
    var input = el.querySelector('input[type="file"]'), accept = input.getAttribute('accept') || '';
    function take(list) {
      var ok = [], bad = [];
      Array.prototype.forEach.call(list, function (f) {
        if (!accepts(f, accept)) bad.push(f.name + ': tipo não aceito');
        else if (opts.maxBytes && f.size > opts.maxBytes) bad.push(f.name + ': maior que ' + fmtBytes(opts.maxBytes));
        else ok.push(f);
      });
      if (opts.maxFiles && ok.length > opts.maxFiles) { bad.push('Use até ' + opts.maxFiles + ' arquivo(s) por vez.'); ok = ok.slice(0, opts.maxFiles); }
      el.classList.toggle('is-error', bad.length > 0 && !ok.length);
      if (bad.length && opts.status) QB.status(opts.status, bad.join(' · '), 'error');
      if (ok.length && opts.onFiles) opts.onFiles(ok);
    }
    input.addEventListener('change', function () { take(input.files); input.value = ''; });
    return {
      input: input,
      open: function () { input.click(); },
      busy: function (on) { el.classList.toggle('is-busy', !!on); input.disabled = !!on; },
      take: take
    };
  };

  /* Botão de copiar: escreve no clipboard e mostra o estado confirmado (.is-done) por 2 s.
     O texto do botão fica num <span data-qb-label>; o ícone, se houver, é mantido. */
  QB.copy = function (btn, text, labels) {
    labels = labels || {};
    var label = btn.querySelector('[data-qb-label]') || btn, idle = label.getAttribute('data-idle') || label.textContent;
    label.setAttribute('data-idle', idle);
    function done(ok) {
      btn.classList.toggle('is-done', ok);
      label.textContent = ok ? (labels.done || 'Copiado') : (labels.fail || 'Não foi possível copiar');
      clearTimeout(btn._qbT); btn._qbT = setTimeout(function () { btn.classList.remove('is-done'); label.textContent = idle; }, 2000);
      return ok;
    }
    function legacy() {
      var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} t.remove(); return ok;
    }
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(function () { return done(true); }, function () { return done(legacy()); });
    return Promise.resolve(done(legacy()));
  };

  function ready() {
    applyTheme();
    document.querySelectorAll('[data-qb-launch]').forEach(initLaunch);
    document.querySelectorAll('[data-qb-catalog]').forEach(initCatalog);
    var y = String(new Date().getFullYear());
    document.querySelectorAll('[data-qb-year]').forEach(function (el) { el.textContent = y; });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', ready) : ready();
})();
