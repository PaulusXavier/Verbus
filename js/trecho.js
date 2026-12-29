/* Verbus — "Usar o trecho selecionado" (js/trecho.js): resumir, corrigir ou formalizar com o Paulus.
   Três travas: só por botão (nada é enviado sozinho), só o texto marcado (sem título, sem o resto do documento) e
   bloqueio quando houver nome ou número de documento (js/trecho-regras.js; o Worker confere de novo).
   Login: usa a sessão do console do Paulus salva neste navegador (mesma origem); o Verbus não guarda senha nem token. */
  (function(){
    const ENDPOINT = 'https://paulus-ia.paulo-ae18.workers.dev';
    const FB_KEY = 'AIzaSyAIj8Un7IVal25a-aaJGspcL_C1O6-SZno';   // chave web do Firebase: pública por desenho (a mesma do console)
    const ROTULOS = { resumir: 'Resumir', corrigir: 'Corrigir', formalizar: 'Formalizar' };
    const btn = $('btnTrecho');
    if(!btn || !window.VerbusTrecho) return;
    let renovado = null;   // token renovado, só na memória

    function sessao(){
      for(const nome of ['sessionStorage', 'localStorage']){
        try{ const s = JSON.parse(window[nome].getItem('paulus.sessao')); if(s && typeof s.token === 'string') return s; }catch(e){}
      }
      return null;
    }
    async function token(){
      const s = sessao();
      if(!s){ renovado = null; return ''; }   // saiu do Paulus: o Verbus também deixa de usar
      if(s.expira > Date.now() + 120000) return s.token;
      if(!s.refresh) return s.expira > Date.now() ? s.token : '';
      if(renovado && renovado.de === s.refresh && renovado.expira > Date.now() + 120000) return renovado.token;
      const r = await fetch('https://securetoken.googleapis.com/v1/token?key=' + FB_KEY, { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, credentials:'omit', referrerPolicy:'no-referrer', body:'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refresh) });
      const j = await r.json().catch(()=>({}));
      if(!r.ok || !j.id_token) return '';
      renovado = { de: s.refresh, token: j.id_token, expira: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
      return renovado.token;
    }

    // ----- o que está marcado
    // O texto é montado nó a nó, guardando onde está cada caractere: assim a troca mexe só nas palavras que mudaram.
    const BLOCO = 'p,li,h1,h2,h3,h4,h5,h6,td,th,blockquote,pre,div';
    function blocoDe(n){ const e = n.nodeType === 1 ? n : n.parentNode; const b = e && e.closest(BLOCO); return b && b !== page && page.contains(b) ? b : page; }
    function visivel(n){
      for(let e = n.parentElement; e && e !== page; e = e.parentElement){
        const st = getComputedStyle(e);
        if(e.hasAttribute('data-hid') || st.display === 'none' || st.visibility === 'hidden') return false;
      }
      return true;
    }
    function mapear(r){
      let texto = '', ultimo = null; const onde = [];   // onde[i] = {no, pos, bloco, preso} ou null (quebra entre blocos)
      const junta = (c, o)=>{ texto += c; onde.push(o); };
      const quebra = ()=>{ if(texto && !texto.endsWith('\n')) junta('\n', null); };
      const andar = document.createTreeWalker(r.commonAncestorContainer.nodeType === 3 ? r.commonAncestorContainer.parentNode : r.commonAncestorContainer, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      for(let n = andar.currentNode; n; n = andar.nextNode()){
        if(!r.intersectsNode(n)) continue;
        if(n.nodeType === 1){ if(n.tagName === 'BR') quebra(); continue; }
        if(!visivel(n)) continue;
        const de = n === r.startContainer ? r.startOffset : 0, ate = n === r.endContainer ? r.endOffset : n.data.length;
        if(de >= ate) continue;
        const bloco = blocoDe(n), preso = !!n.parentElement.closest('[contenteditable="false"]');
        if(ultimo && bloco !== ultimo) quebra();
        ultimo = bloco;
        for(let i = de; i < ate; i++){
          const c = n.data[i];
          if(/[\u200B-\u200D\uFEFF]/.test(c)) continue;
          junta(/\s/.test(c) ? ' ' : c, { no:n, pos:i, bloco, preso });
        }
      }
      // apara as pontas (o Paulus recebe o texto sem espaços sobrando)
      let i = 0, f = texto.length;
      while(i < f && /\s/.test(texto[i])) i++;
      while(f > i && /\s/.test(texto[f - 1])) f--;
      return { texto:texto.slice(i, f), onde:onde.slice(i, f) };
    }
    function marcado(){
      const s = getSelection();
      let r = s.rangeCount && !s.isCollapsed && page.contains(s.anchorNode) && page.contains(s.focusNode) ? s.getRangeAt(0).cloneRange() : null;
      if(!r && savedRange && !savedRange.collapsed && page.contains(savedRange.startContainer) && page.contains(savedRange.endContainer)) r = savedRange.cloneRange();
      return r ? Object.assign({ range:r }, mapear(r)) : { range:null, texto:'', onde:[] };
    }

    // ----- o que mudou (palavra por palavra)
    const pedacos = t=>t.match(/[A-Za-zÀ-ÿ0-9]+|\n|[^\S\n]+|[^A-Za-zÀ-ÿ0-9\s]/g) || [];
    // Devolve [{de, ate, velho, novo}] em posições do texto original.
    function diferencas(velho, novo){
      const a = pedacos(velho), b = pedacos(novo);
      const t = Array.from({ length:a.length + 1 }, ()=>new Uint16Array(b.length + 1));
      for(let i = a.length - 1; i >= 0; i--) for(let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i+1][j+1] + 1 : Math.max(t[i+1][j], t[i][j+1]);
      const saida = []; let i = 0, j = 0, pos = 0, h = null;
      while(i < a.length || j < b.length){
        if(i < a.length && j < b.length && a[i] === b[j]){
          h = null;   // cada palavra é uma troca à parte, para não misturar formatações
          pos += a[i].length; i++; j++; continue;
        }
        if(!h){ h = { de:pos, ate:pos, velho:'', novo:'' }; saida.push(h); }
        if(j >= b.length || (i < a.length && t[i+1][j] >= t[i][j+1])){ h.velho += a[i]; pos += a[i].length; h.ate = pos; i++; }
        else{ h.novo += b[j]; j++; }
      }
      return saida;
    }
    // Onde aplicar cada mudança no documento; null se alguma juntaria parágrafos ou mexeria em citação/campo.
    function alvos(onde, mudancas){
      const lista = [];
      for(const m of mudancas){
        if(m.novo.includes('\n') || m.velho.includes('\n')) return null;
        const r = document.createRange();
        if(m.ate > m.de){
          const parte = onde.slice(m.de, m.ate);
          if(parte.some(o=>!o || o.preso || o.bloco !== parte[0].bloco)) return null;
          const u = parte[parte.length - 1];
          r.setStart(parte[0].no, parte[0].pos); r.setEnd(u.no, u.pos + 1);
        }else{
          const antes = onde[m.de - 1], depois = onde[m.de];
          if(antes && !antes.preso) r.setStart(antes.no, antes.pos + 1);
          else if(depois && !depois.preso) r.setStart(depois.no, depois.pos);
          else return null;
          r.collapse(true);
        }
        lista.push({ range:r, novo:m.novo });
      }
      return lista;
    }
    function aplicar(lista){
      // de trás para a frente, para as posições anteriores continuarem valendo
      for(let k = lista.length - 1; k >= 0; k--){
        page.focus();
        const s = getSelection(); s.removeAllRanges(); s.addRange(lista[k].range);
        if(lista[k].novo) exec('insertText', lista[k].novo); else exec('delete');
      }
    }
    function marcada(velho, mudancas){
      const caixa = el('div', '', 'trecho-dif'); let pos = 0;
      for(const m of mudancas){
        caixa.append(velho.slice(pos, m.de));
        if(m.velho) caixa.append(el('del', m.velho));
        if(m.novo) caixa.append(el('ins', m.novo));
        pos = m.ate;
      }
      caixa.append(velho.slice(pos));
      return caixa;
    }

    // ----- janela
    const el = (tag, texto, cls)=>{ const n = document.createElement(tag); if(texto) n.textContent = texto; if(cls) n.className = cls; return n; };
    function abrir(){
      const { range, texto, onde } = marcado();
      const c = VerbusTrecho.conferirTrecho(texto);
      const d = el('dialog', '', 'vdlg'), corpo = el('div'), msg = el('p', '', 'vmsg'), linha = el('div', '', 'dlgrow');
      msg.setAttribute('role', 'alert');
      linha.style.justifyContent = 'flex-end';
      const fechar = el('button', 'Fechar'); fechar.type = 'button'; fechar.onclick = ()=>d.close();
      let pedido = null, inicio = [];
      d.addEventListener('close', ()=>{ if(pedido) pedido.abort(); d.remove(); });
      d.append(el('h3', 'Usar o trecho selecionado'), corpo, msg, linha);
      linha.append(fechar);

      const caixa = (valor, rotulo)=>{ const l = el('label', rotulo), t = el('textarea'); t.rows = 7; t.readOnly = true; t.value = valor; l.append(t); return l; };

      if(!c.ok){
        msg.textContent = c.texto;
      }else{
        corpo.append(caixa(c.trecho, 'Só este texto será enviado ao Paulus:'), el('p', 'Confira se não há nome, iniciais ou outro dado que identifique alguém: o bloqueio automático não reconhece tudo.', 'cq'));
        const botoes = Object.keys(ROTULOS).map(tarefa=>{
          const b = el('button', ROTULOS[tarefa]); b.type = 'button'; b.dataset.tarefa = tarefa;
          b.onclick = ()=>enviar(tarefa);
          linha.append(b);
          return b;
        });
        async function enviar(tarefa){
          botoes.forEach(b=>b.disabled = true);
          msg.textContent = 'Enviando…';
          pedido = new AbortController();
          const prazo = setTimeout(()=>pedido.abort(), 90000);
          try{
            const tk = await token();
            if(!tk) throw new Error('Entre no console do Paulus neste mesmo navegador, marcando "Manter conectado neste aparelho", e tente de novo.');
            const r = await fetch(ENDPOINT + '/trecho', { method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer ' + tk}, credentials:'omit', referrerPolicy:'no-referrer', signal:pedido.signal, body:JSON.stringify({ tarefa, trecho:c.trecho }) });
            const j = await r.json().catch(()=>({}));
            if(r.status === 401) throw new Error('A sessão do Paulus venceu. Entre de novo no console e tente outra vez.');
            if(!r.ok || !j.sugestao) throw new Error(j.erro || j.texto || 'O Paulus não respondeu agora. O documento não foi alterado.');
            resultado(j);
          }catch(e){
            if(d.isConnected) msg.textContent = e.name === 'AbortError' || e.name === 'TypeError' ? 'Sem resposta do Paulus (confira a internet). O documento não foi alterado.' : e.message;
            botoes.forEach(b=>b.disabled = false);
          }finally{ clearTimeout(prazo); }
        }
        function resultado(j){
          if(!d.isConnected) return;
          msg.textContent = '';
          const sugestao = j.sugestao.replace(/\r/g, '').replace(/\n{2,}/g, '\n').trim();
          const mudancas = diferencas(c.trecho, sugestao);
          if(!mudancas.length){ corpo.replaceChildren(el('p', 'O Paulus não sugeriu nenhuma mudança.')); linha.replaceChildren(fechar); return; }
          corpo.replaceChildren();
          // em resumo e reescrita longa a marcação vira ruído: mostra só quando a maior parte foi mantida
          const mexido = mudancas.reduce((n, m)=>n + m.velho.length, 0) / c.trecho.length;
          if(mexido < 0.5){ const l = el('div', 'O que muda:', 'trecho-rotulo'); l.append(marcada(c.trecho, mudancas)); corpo.append(l); }
          corpo.append(caixa(sugestao, 'Sugestão (confira antes de usar):'));
          (j.avisos || []).forEach(a=>corpo.append(el('p', '⚠ ' + a, 'vmsg')));
          const copiar = el('button', 'Copiar'); copiar.type = 'button';
          copiar.onclick = ()=>navigator.clipboard.writeText(sugestao).then(()=>{ msg.textContent = 'Copiado.'; }, ()=>{ msg.textContent = 'Não consegui copiar: marque o texto e use Ctrl+C.'; });
          const outra = el('button', 'Voltar'); outra.type = 'button';
          outra.onclick = ()=>{ msg.textContent = ''; botoes.forEach(b=>b.disabled = false); corpo.replaceChildren(...inicio); linha.replaceChildren(fechar, ...botoes); };
          linha.replaceChildren(fechar, outra, copiar);
          if(alvos(onde, mudancas)){
            const trocar = el('button', 'Aplicar no documento', 'vok'); trocar.type = 'button';
            trocar.onclick = ()=>{
              d.close();   // com a janela modal aberta o documento fica inerte
              if(mapear(range).texto !== texto){ alert('O trecho mudou desde o envio. Nada foi alterado.'); return; }
              aplicar(alvos(mapear(range).onde, mudancas));
            };
            linha.append(trocar);
          }else{
            corpo.append(el('p', 'A sugestão junta ou separa parágrafos, ou mexe em citação ou campo: use Copiar.', 'cq'));
          }
        }
        inicio = [...corpo.childNodes];
      }
      document.body.appendChild(d);
      d.showModal();
    }

    window.VerbusSessao = { token, endpoint:ENDPOINT };   // o copiloto (paulus-verbus.js) usa a mesma sessão
    btn.addEventListener('mousedown', e=>e.preventDefault());
    btn.addEventListener('click', abrir);
  })();
