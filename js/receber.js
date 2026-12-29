/* Verbus — pedido vindo do Paulus: abre um modelo pronto e preenche a identificação.
   (js/receber.js). O tipo vem no endereço (#modelo=estudo) e os dados pessoais pelo localStorage deste aparelho (mesma origem),
   para não ficarem no endereço nem no histórico. O pedido é apagado assim que é lido e vale por 10 minutos. */
  const PEDIDO_CHAVE = 'verbus_pedido';
  const PEDIDO_MODELOS = {
    relatorio: ()=>[tplRelatorio(), 'Relatório Informativo'],
    encaminhamento: ()=>[tplEncaminhamento(), 'Encaminhamento'],
    desligamento: ()=>[tplDesligamento(), 'Termo de Desligamento'],
    cesta: ()=>[tplDeclaracaoEntrega(), 'Declaração de Entrega de Cesta'],
    estudo: ()=>[tplEstudoCaso(), 'Estudo de Caso'],
    ficha: ()=>[tplFichaConviver(), 'Ficha de Inscrição Conviver']
  };
  const PEDIDO_ROTULOS = {
    nome: ['nome', 'nome do adolescente/criança', 'eu,'],
    nascimento: ['data de nascimento', 'dn'],
    idade: ['idade'],
    cpf: ['cpf', 'cpf nº', 'cpf integrante'],
    nis: ['nis'],
    telefone: ['telefone', 'contato', 'tel.', 'contato telefônico'],
    endereco: ['endereço', 'logradouro'],
    bairro: ['bairro'],
    assunto: ['assunto']
  };
  const pedidoTexto = n=>(n.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/:$/, '');
  const pedidoVazia = td=>!!td && !td.textContent.trim() && !td.querySelector('img');
  // Preenche o primeiro lugar de cada campo (na declaração de cesta, as duas vias). Devolve o HTML e o que não coube no modelo.
  function preencherModelo(html, campos, tipo){
    const caixa = document.createElement('div'); caixa.innerHTML = html;
    const sobras = [];
    Object.keys(PEDIDO_ROTULOS).forEach(campo=>{
      const valor = String(campos[campo] || '').trim(); if(!valor) return;
      const nomes = PEDIDO_ROTULOS[campo];
      // o rótulo é um <b> ou a célula inteira; o cabeçalho cinza da composição familiar fica de fora por vir depois
      let alvos = [...caixa.querySelectorAll('td, td b')].filter(n=>nomes.includes(pedidoTexto(n)));
      alvos = alvos.filter(n=>!(n.tagName === 'TD' && alvos.some(o=>o !== n && n.contains(o))));
      if(!alvos.length){ sobras.push(campo); return; }
      (tipo === 'cesta' ? alvos : alvos.slice(0, 1)).forEach(alvo=>{
        const td = alvo.closest('td'), prox = td.nextElementSibling;
        if(pedidoTexto(td) === pedidoTexto(alvo) && pedidoVazia(prox)){
          const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor), barra = prox.nextElementSibling;
          if(d && barra && barra.textContent.trim() === '/'){
            const m = barra.nextElementSibling, a = m.nextElementSibling.nextElementSibling;
            prox.textContent = d[1]; m.textContent = d[2]; a.textContent = d[3];
          } else prox.textContent = valor;
        } else if(alvo === td) td.append(' ' + valor);
        else alvo.after(document.createTextNode(' ' + valor));
      });
    });
    return {html: caixa.innerHTML, sobras};
  }
  function receberPedido(){
    const m = /^#modelo=([a-z]+)$/.exec(location.hash); if(!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    let campos = {};
    try{
      const p = JSON.parse(localStorage.getItem(PEDIDO_CHAVE) || 'null');
      localStorage.removeItem(PEDIDO_CHAVE);
      if(p && p.tipo === m[1] && Date.now() - p.t < 600000) campos = p.campos || {};
    }catch(e){}
    if(!Object.prototype.hasOwnProperty.call(PEDIDO_MODELOS, m[1])) return;
    const [t, nome] = PEDIDO_MODELOS[m[1]]();
    t.html = preencherModelo(t.html, campos, m[1]).html;
    newFromTemplate(t, campos.nome ? nome + ' - ' + campos.nome : nome);
  }
  window.addEventListener('hashchange', receberPedido);
