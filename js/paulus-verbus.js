/* Verbus — Paulus como copiloto (js/paulus-verbus.js): conversa, botões rápidos, comandos "/" e ações no editor.
   Regra: o Paulus NÃO lê o documento. Este arquivo nunca lê o texto da folha, o título, a seleção nem os
   documentos salvos; vai para a IA só o que a pessoa digita na conversa (e o núcleo barra dado pessoal).
   As ações apenas acionam botões e funções que o próprio editor já tem. */
(function(){
  const M = window.VerbusMascote;
  if(!M) return;
  const PADRAO_ENDPOINT = 'https://paulus-ia.paulo-ae18.workers.dev';
  let painel = null, conversa, caixa, enviarBtn, pararBtn, pedido = null, pronto = false, carregando = null;

  const criar = (tag, cls, texto)=>{ const n = document.createElement(tag); if(cls) n.className = cls; if(texto) n.textContent = texto; return n; };
  const botao = (texto, fn, cls)=>{ const b = criar('button', cls || 'paulus-cmd', texto); b.type = 'button'; b.addEventListener('click', fn); return b; };

  // ----- ações do editor
  const clicar = id=>()=>{ const b = document.getElementById(id); if(b) b.click(); estreito(); };
  const estreito = ()=>{ if(matchMedia('(max-width:700px)').matches) fechar(); };
  const noNovo = id=>()=>{ newDoc(); clicar(id)(); };
  const modelo = (fn, nome)=>()=>{ newFromTemplate(fn(), nome); estreito(); };

  function acoes(){
    const a = (id, titulo, rotulos, executar, extra)=>window.Paulus.registrarAcao(Object.assign({ id, titulo, rotulos, executar }, extra));
    [['inicio', 'Página Inicial'], ['inserir', 'Inserir'], ['design', 'Design'], ['layout', 'Layout'], ['referencias', 'Referências ABNT'], ['correspondencias', 'Correspondências'], ['revisao', 'Revisão'], ['exibir', 'Exibir'], ['desenvolvedor', 'Desenvolvedor']]
      .forEach(([k, t])=>{
        const nomes = k === 'referencias' ? [t, 'Referências'] : [t];
        a('aba-' + k, t, nomes.flatMap(n=>['guia ' + n, 'aba ' + n, n]), clicar('tab-' + k));
      });
    // documentos novos (o atual continua salvo na lista de documentos)
    a('nova-abnt', 'Novo documento', ['novo documento', 'documento novo', 'novo documento abnt'], ()=>{ newDoc(); estreito(); });
    [['oficio', 'cmOficio', 'Novo ofício', ['novo oficio', 'oficio', 'modelo de oficio']], ['memorando', 'cmMemo', 'Novo memorando', ['novo memorando', 'memorando', 'modelo de memorando']],
      ['declaracao', 'cmDecl', 'Nova declaração', ['nova declaracao', 'modelo de declaracao']], ['carta', 'cmCarta', 'Nova carta', ['nova carta', 'modelo de carta']],
      ['requerimento', 'cmReq', 'Novo requerimento', ['novo requerimento', 'modelo de requerimento']]]
      .forEach(([k, id, t, r])=>a('modelo-' + k, t, r, noNovo(id)));
    a('modelo-relatorio', 'Relatório Informativo', ['relatorio informativo', 'modelo de relatorio'], modelo(()=>tplRelatorio(), 'Relatório Informativo'));
    a('modelo-encaminhamento', 'Modelo de encaminhamento', ['modelo de encaminhamento', 'novo encaminhamento'], modelo(()=>tplEncaminhamento(), 'Encaminhamento'));
    a('modelo-estudo', 'Estudo de Caso', ['estudo de caso', 'modelo de estudo de caso'], modelo(()=>tplEstudoCaso(), 'Estudo de Caso'));
    // ferramentas
    [['revisar', 'btnRev', 'Revisão de ortografia', ['ortografia', 'revisao de ortografia', 'corretor']],
      ['contagem', 'btnCount', 'Contagem de palavras', ['contagem de palavras', 'contar palavras']],
      ['localizar', 'btnFind', 'Localizar', ['localizar']], ['substituir', 'btnRepl', 'Substituir', ['substituir']],
      ['ditar', 'btnDict', 'Ditado por voz', ['ditado', 'ditar']], ['ler', 'btnSpeak', 'Ler em voz alta', ['ler em voz alta']],
      ['tabela', 'btnTable', 'Inserir tabela', ['inserir tabela', 'tabela']], ['imagem', 'btnImg', 'Inserir imagem', ['inserir imagem']],
      ['quebra', 'btnPb', 'Quebra de página', ['quebra de pagina', 'inserir quebra de pagina']],
      ['numero-pagina', 'btnPgNum', 'Número de página', ['numero de pagina']], ['cabecalho', 'btnHdr', 'Cabeçalho', ['cabecalho']], ['rodape', 'btnFtr', 'Rodapé', ['rodape']],
      ['sumario', 'btnToc', 'Inserir sumário', ['sumario', 'inserir sumario', 'indice']], ['nota', 'btnFn', 'Nota de rodapé', ['nota de rodape']],
      ['citacao', 'btnCite', 'Inserir citação', ['citacao', 'inserir citacao']], ['fontes', 'btnRefs', 'Gerenciar fontes', ['gerenciar fontes']],
      ['pagina', 'btnPgDlg', 'Configurar página', ['configurar pagina', 'margens']], ['tema', 'btnTheme', 'Tema claro ou escuro', ['tema escuro', 'tema claro', 'modo escuro']],
      ['salvar', 'btnQSave', 'Salvar', ['salvar', 'salvar documento']], ['imprimir', 'btnPrint', 'Imprimir', ['imprimir']],
      ['menu', 'btnFile', 'Menu Arquivo', ['menu arquivo', 'arquivo']], ['trecho', 'btnTrecho', 'Revisar o trecho marcado', ['trecho marcado', 'revisar trecho']]]
      .forEach(([k, id, t, r])=>a(k, t, r, clicar(id)));
    // muda a formatação do documento inteiro: só com confirmação
    a('abnt', 'Aplicar ABNT', ['aplicar abnt', 'formatar em abnt'], ()=>{ if(confirm('Aplicar a formatação ABNT ao documento aberto?')) clicar('btnAbnt')(); }, { confirmar:true });
  }

  function iniciar(){
    if(carregando) return carregando;
    carregando = new Promise((ok, falha)=>{
      if(window.Paulus) return ok();
      const s = document.createElement('script'); s.src = 'js/paulus.v1.js';
      s.onload = ok; s.onerror = ()=>{ s.remove(); falha(new Error('sem núcleo')); };
      document.head.appendChild(s);
    }).then(()=>{
      const sessao = window.VerbusSessao;
      window.Paulus.init({ app:'verbus', endpoint:sessao ? sessao.endpoint : PADRAO_ENDPOINT, conhecimentoUrl:'conhecimento.json',
        token:sessao ? sessao.token : null, semPdf:true, portugues:false });
      pronto = true;
    }).catch(e=>{ carregando = null; throw e; });
    return carregando;
  }

  // ----- conversa
  function rolar(){ conversa.scrollTop = conversa.scrollHeight; }
  // Markdown simples, sempre por textContent (nada de innerHTML com texto da IA).
  function escrever(no, texto){
    no.textContent = '';
    String(texto || '').split(/(\*\*[^*\n]+\*\*)/).forEach(p=>{
      if(/^\*\*[^*]+\*\*$/.test(p)) no.append(criar('strong', '', p.slice(2, -2)));
      else no.append(p.replace(/^#{1,4}\s+/gm, ''));
    });
  }
  function mensagem(texto, eu){
    const m = criar('div', 'pv-msg' + (eu ? ' pv-eu' : '')); escrever(m, texto);
    conversa.append(m); rolar(); return m;
  }
  function barra(botoes){ if(!botoes.length) return; const d = criar('div', 'pv-botoes'); d.append(...botoes); conversa.append(d); }

  function mostrarResultado(r, saida){
    if(!r){ escrever(saida, 'Não consegui responder agora.'); return; }
    escrever(saida, (r.titulo ? '**' + r.titulo + '**\n' : '') + (r.texto || 'Pronto.'));
    (r.telefones || []).forEach(t=>saida.append(criar('div', 'pv-fone', t.numero + (t.nome ? ' · ' + t.nome : ''))));
    (r.avisos || []).forEach(a=>saida.append(criar('div', 'pv-aviso', '⚠ ' + a)));
    if(r.svg){ const i = criar('img', 'pv-svg'); i.alt = 'Desenho'; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg); saida.append(i); }
    const fontes = [...new Set((r.fontes || []).map(f=>[f.documento, f.referencia].filter(Boolean).join(', ')).filter(Boolean))];
    if(fontes.length){ const d = criar('details', 'pv-fontes'); d.append(criar('summary', '', 'Fontes (' + fontes.length + ')'), ...fontes.map(f=>criar('div', '', f))); saida.append(d); }
    const botoes = [];
    (r.acoes || []).forEach(a=>botoes.push(botao(a.rotulo, ()=>a.executar())));
    (r.opcoesAcoes || []).slice(0, 6).forEach(a=>botoes.push(botao(a.rotulo, ()=>enviar('abrir ' + a.rotulo))));
    (r.sugestoes || []).forEach(s=>botoes.push(botao(s, ()=>enviar(s))));
    if(r.texto && r.tipo !== 'acao' && r.tipo !== 'bloqueio') botoes.push(botao('Copiar resposta', e=>{
      const b = e.currentTarget;
      navigator.clipboard.writeText(r.texto).then(()=>{ b.textContent = 'Copiado'; }, ()=>{ b.textContent = 'Não consegui copiar'; });
    }));
    barra(botoes);
  }

  async function enviar(texto){
    texto = String(texto || '').trim();
    if(!texto || pedido) return;
    const minha = mensagem(texto, true), saida = mensagem('pensando…');
    const eu = pedido = new AbortController();
    enviarBtn.hidden = true; pararBtn.hidden = false; M.estado('pensando');
    let fim = 'repouso';
    try{
      await iniciar();
      if(!pronto) throw new Error('sem núcleo');
      const r = await window.Paulus.perguntar(texto, { sinal:eu.signal, semPdf:true, onToken:(t, visivel)=>{ M.estado('escrevendo'); escrever(saida, visivel); rolar(); } });
      if(r && r.tipo === 'bloqueio') minha.textContent = '(mensagem ocultada: tinha dado pessoal)';
      if(r && (r.tipo === 'bloqueio' || r.tipo === 'crise')) fim = 'atento';
      else if(r && (r.tipo === 'erro' || r.tipo === 'sem_resposta' || r.tipo === 'acao_desconhecida')) fim = 'duvida';
      mostrarResultado(r, saida);
    }catch(e){
      fim = 'duvida';
      escrever(saida, eu.signal.aborted ? 'Interrompido.' : 'Não consegui carregar o Paulus. Confira a internet e tente de novo.');
      if(!eu.signal.aborted) barra([botao('Tentar de novo', ()=>enviar(texto))]);
    }finally{
      pedido = null; enviarBtn.hidden = false; pararBtn.hidden = true; M.estado(fim); rolar();
    }
  }

  // ----- painel
  function montarPainel(){
    painel = criar('aside'); painel.id = 'paulusPainel'; painel.setAttribute('aria-label', 'Paulus, copiloto do Verbus');
    const topo = criar('header'), nome = criar('div', 'pv-nome');
    nome.append(M.criar(), criar('strong', '', 'Verbus · Paulus'));
    topo.append(nome, botao('✕', fechar, 'pv-x')); topo.lastChild.setAttribute('aria-label', 'Fechar');
    conversa = criar('div', 'pv-conversa'); conversa.setAttribute('aria-live', 'polite');
    const rodape = criar('div', 'pv-rodape'), rapidos = criar('div', 'pv-botoes'), menu = criar('div', 'pv-botoes pv-menu'), linha = criar('div', 'pv-linha');
    caixa = criar('textarea'); caixa.rows = 2; caixa.placeholder = 'Pergunte ou digite / para os comandos'; caixa.setAttribute('aria-label', 'Mensagem para o Paulus');
    const mandar = ()=>{ if(pedido) return; const t = caixa.value; caixa.value = ''; menu.textContent = ''; enviar(t); };
    enviarBtn = botao('Enviar', mandar, 'pv-enviar');
    pararBtn = botao('Parar', ()=>{ if(pedido) pedido.abort(); }, 'pv-enviar'); pararBtn.hidden = true;
    linha.append(caixa, enviarBtn, pararBtn);
    rodape.append(menu, rapidos, linha, criar('p', 'pv-aviso', 'Não leio o seu documento. Não escreva nomes nem documentos de pessoas.'));
    painel.append(topo, conversa, rodape);
    painel.addEventListener('keydown', e=>{ if(e.key === 'Escape'){ e.stopPropagation(); fechar(); } });
    caixa.addEventListener('input', ()=>M.estado(caixa.value ? 'ouvindo' : 'repouso'));
    document.body.append(painel);
    mensagem('Oi! Eu sou o Paulus, aqui como Verbus, seu copiloto. Abro guias e ferramentas, crio modelos e tiro dúvidas. Não leio o seu documento.');
    iniciar().then(()=>{
      acoes();
      window.Paulus.comandos.montar({ caixa, botoes:rapidos, menu, enviar });
      caixa.addEventListener('keydown', e=>{ if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); mandar(); } });
    }).catch(()=>{ mensagem('Não consegui carregar o Paulus. Confira a internet e recarregue a página.'); });
  }
  function abrir(){
    if(!painel) montarPainel();
    painel.hidden = false; M.mostrar(false);
    document.body.classList.add('pv-aberto');
    document.getElementById('btnPaulus').setAttribute('aria-expanded', 'true');
    caixa.focus();
  }
  function fechar(){
    if(!painel) return;
    painel.hidden = true; M.mostrar(true);
    document.body.classList.remove('pv-aberto');
    document.getElementById('btnPaulus').setAttribute('aria-expanded', 'false');
  }

  M.montar(abrir);
})();
