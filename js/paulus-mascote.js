/* Verbus — mascote do Paulus (js/paulus-mascote.js): uma folha com rosto e caneta, desenho próprio.
   Só muda de aparência e mostra dicas fixas: não lê o documento. Estados (data-estado): repouso, atento,
   ouvindo, pensando, escrevendo, duvida, dormindo. O painel (js/paulus-verbus.js) usa este mesmo desenho. */
window.VerbusMascote = (function(){
  const SVG = '<svg class="pvm" viewBox="0 0 80 92" data-estado="repouso" aria-hidden="true" focusable="false">'
    + '<ellipse class="pvm-sombra" cx="40" cy="87" rx="22" ry="3.5"/>'
    + '<g class="pvm-corpo">'
    + '<path class="pvm-pe" d="M31 74v9h-7M49 74v9h7"/>'
    + '<path class="pvm-folha" d="M16 8h34l16 16v48a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V10a2 2 0 0 1 2-2z"/>'
    + '<path class="pvm-dobra" d="M50 8v12a4 4 0 0 0 4 4h12z"/>'
    + '<path class="pvm-faixa" d="M14 64h52v8a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5z"/>'
    + '<path class="pvm-linha" d="M22 18h19M22 24h13"/>'
    + '<path class="pvm-sobr" d="M25 34q5-4 10-1M45 33q5-3 10 1"/>'
    + '<g class="pvm-olhos"><circle cx="30" cy="42" r="4.2"/><circle cx="50" cy="42" r="4.2"/><circle class="pvm-luz" cx="31.5" cy="40.5" r="1.3"/><circle class="pvm-luz" cx="51.5" cy="40.5" r="1.3"/></g>'
    + '<path class="pvm-sono" d="M26 43h8M46 43h8"/>'
    + '<path class="pvm-boca" d="M33 53q7 6 14 0"/>'
    + '<ellipse class="pvm-boca-o" cx="40" cy="55" rx="3.5" ry="3"/>'
    + '<g class="pvm-braco"><path class="pvm-pe" d="M65 55q8 0 8-8"/><path class="pvm-caneta" d="M70 49l5-19 5 1-4 19z"/><path class="pvm-pena" d="M75 30l4-7 1 8z"/></g>'
    + '<path class="pvm-pe" d="M15 54q-8 2-9 10"/>'
    + '</g>'
    + '<text class="pvm-marca pvm-interroga" x="68" y="16">?</text><text class="pvm-marca pvm-z" x="66" y="14">z</text>'
    + '<g class="pvm-marca pvm-pontos"><circle cx="62" cy="6" r="2.5"/><circle cx="69" cy="6" r="2.5"/><circle cx="76" cy="6" r="2.5"/></g>'
    + '</svg>';

  // Dicas sobre o editor. São fixas: nenhuma depende do que está escrito.
  const DICAS = [
    'Precisa de um ofício? Toque em mim e digite /oficio.',
    'Ctrl+S grava no mesmo arquivo (no Chrome e no Edge).',
    'F7 abre a revisão de ortografia.',
    'Marque um trecho e use Revisão > Paulus para corrigir ou resumir.',
    'Na guia Referências ficam as citações no padrão ABNT.',
    'Peça “abrir sumário” que eu insiro o índice para você.',
    'Não leio o seu documento. Pergunte sem nomes de pessoas.'
  ];

  let botao = null, balao = null, relogio = 0, proxima = 0, aoTocar = null;
  const desenhos = new Set();

  function criar(){
    const caixa = document.createElement('div'); caixa.innerHTML = SVG;
    const s = caixa.firstChild; desenhos.add(s);
    return s;
  }
  function estado(nome){
    desenhos.forEach(s=>s.setAttribute('data-estado', nome));
  }
  function dizer(texto, ms){
    if(!balao || botao.hidden) return;
    clearTimeout(relogio);
    balao.textContent = texto; balao.hidden = !texto;
    if(texto) relogio = setTimeout(()=>{ balao.hidden = true; }, ms || 7000);
  }
  function mostrar(sim){
    if(!botao) return;
    botao.hidden = !sim;
    if(!sim){ clearTimeout(relogio); balao.hidden = true; }
  }

  function montar(tocar){
    aoTocar = tocar;
    botao = document.createElement('button');
    botao.type = 'button'; botao.id = 'btnPaulus';
    botao.setAttribute('aria-label', 'Abrir o Paulus, copiloto do Verbus');
    botao.setAttribute('aria-expanded', 'false');
    botao.title = 'Paulus, o copiloto do Verbus (não lê o documento)';
    botao.appendChild(criar());
    botao.addEventListener('mousedown', e=>e.preventDefault());   // o cursor continua na folha
    botao.addEventListener('click', ()=>aoTocar());
    balao = document.createElement('div');
    balao.id = 'pvBalao'; balao.hidden = true; balao.setAttribute('role', 'status');
    balao.addEventListener('click', ()=>aoTocar());
    document.body.append(balao, botao);
    const rede = ()=>estado(navigator.onLine === false ? 'dormindo' : 'repouso');
    addEventListener('online', rede); addEventListener('offline', rede); rede();
    // uma saudação ao abrir e, depois, uma dica de vez em quando, sem interromper quem está digitando
    let digitou = 0;
    document.addEventListener('keydown', ()=>{ digitou = Date.now(); if(balao) balao.hidden = true; }, true);
    setTimeout(()=>dizer('Oi! Sou o Verbus. Toque em mim se precisar de ajuda.'), 1500);
    setInterval(()=>{
      if(document.hidden || Date.now() - digitou < 60000 || document.querySelector('dialog[open]')) return;
      dizer(DICAS[proxima++ % DICAS.length]);
    }, 5 * 60000);
  }
  return { montar, criar, estado, dizer, mostrar };
})();
