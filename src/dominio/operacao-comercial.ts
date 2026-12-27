import type { Ator } from './acesso';
import type { AcaoSensivel } from './aprovacoes';
import type { Registro } from './auditoria';
import { CANAIS, COMERCIAIS, destinoDe, ehComercial, ETAPAS, FORMATOS, nomeComercial, ORIGENS, repetido, SITUACOES_LEAD, type Canal, type ComercialId, type DadosEntrega, type DadosLead, type EtapaOportunidade, type Lead, type SituacaoLead } from './comercial';
import type { Contexto, Operacao } from './operacao';
import { curto, exige, longo } from './regras';
import { agoraNoBrasil, impedimento, type Achado, type Contagem, type Execucao, type Local } from './rotina';
import type { Tarefa } from './tarefas';

export type ComandoComercial =
  | { tipo: 'enviarMensagem'; agente: ComercialId; texto: string }
  | ({ tipo: 'criarLead'; agente: ComercialId } & DadosLead)
  | ({ tipo: 'editarLead'; lead: string } & DadosLead)
  | { tipo: 'conferirLead'; lead: string }
  | { tipo: 'apagarLead'; lead: string }
  | { tipo: 'avaliarLead'; lead: string; situacao: SituacaoLead; motivo?: string }
  | { tipo: 'criarOportunidade'; lead: string; titulo: string; proximoPasso: string }
  | { tipo: 'moverOportunidade'; lead: string; oportunidade: string; etapa: EtapaOportunidade }
  | { tipo: 'prepararAbordagem'; lead: string; canal: Canal; mensagem: string }
  | { tipo: 'registrarEnvio'; lead: string; abordagem: string }
  | { tipo: 'registrarResposta'; lead: string; abordagem: string; resposta: string }
  | ({ tipo: 'entregarMissao'; tarefa: string } & DadosEntrega)
  | { tipo: 'consolidar'; entregas: string[]; titulo: string; texto: string }
  | { tipo: 'iniciarRotina'; agente: ComercialId; /** Pedido pela pessoa, fora do horário. */ manual?: boolean }
  | { tipo: 'concluirRotina'; execucao: string; achados: Achado[]; recusados: string[]; fontes: string[]; locais?: Local[]; vistos?: string[] }
  | { tipo: 'falharRotina'; execucao: string; erro: string };

/** O que a operação principal empresta: registro, busca de tarefa e pedido de aprovação. */
export interface Apoio {
  registra(tipo: string, texto: string, ref?: Partial<Registro>): void; acharTarefa(id: string): Tarefa;
  pedir(acao: AcaoSensivel, titulo: string, detalhe: string, dados: Record<string, string>, lead: Lead): string;
}

export function aplicarComercial(n: Operacao, c: ComandoComercial, ator: Ator, x: Contexto, ap: Apoio): string {
  /** Um agente só enxerga e altera a própria lista. */
  const dono = (id: ComercialId) => { exige(ehComercial(id), 'Este agente não é comercial.'); exige(ator.tipo !== 'agente' || ator.id === id, 'Um agente só mexe nos próprios leads e na própria conversa.'); };
  const acharLead = (id: string) => { const l = n.leads.find((y) => y.id === id); exige(l, 'Lead não encontrado.'); exige(!l.apagado, 'Os dados deste lead foram apagados.'); dono(l.agente); return l; };
  const poe = (l: Lead) => { n.leads = n.leads.map((y) => (y.id === l.id ? { ...l, mudouEm: x.agora } : y)); return l; };
  const refs = (l: Lead): Partial<Registro> => ({ agente: l.agente, lead: l.id, tarefa: l.missao ?? undefined });
  const dadosLead = (d: DadosLead, de: ComercialId): DadosLead => {
    exige(Object.hasOwn(ORIGENS, d.origem), 'Escolha a origem da informação.'); if (d.missao) exige(ap.acharTarefa(d.missao).agente === de, 'Esta missão é de outro agente.');
    const l = (k: 'segmento' | 'cidade' | 'site' | 'instagram' | 'telefone' | 'email' | 'whatsapp' | 'endereco', nome: string) => { const t = longo(d[k] ?? '', nome); exige(t.length <= 300, `${nome}: use até 300 caracteres.`); return t; }, estado = d.estado.trim().toUpperCase(); exige(/^([A-Z]{2})?$/.test(estado), 'Estado: use a sigla, como SP.');
    const fonte = longo(d.fonte, 'Fonte'); exige(fonte, 'Preencha: Fonte da informação.'); exige(fonte.length <= 1000, 'Fonte da informação: texto longo demais.');
    return { nome: curto(d.nome, 'Nome do negócio'), fonte, origem: d.origem, segmento: l('segmento', 'Segmento'), cidade: l('cidade', 'Cidade'), estado, site: l('site', 'Site'), instagram: l('instagram', 'Instagram'), telefone: l('telefone', 'Telefone'), email: l('email', 'E-mail'), necessidade: longo(d.necessidade, 'Necessidade'), justificativa: longo(d.justificativa, 'Justificativa'), mensagem: longo(d.mensagem, 'Mensagem sugerida'), observacoes: longo(d.observacoes, 'Observações'), missao: d.missao || null, whatsapp: l('whatsapp', 'WhatsApp'), endereco: l('endereco', 'Endereço') };
  };
  const meus = (id: ComercialId, menos = '') => n.leads.filter((l) => l.agente === id && l.id !== menos && !l.apagado);
  const cria = (de: ComercialId, d: DadosLead, situacao: SituacaoLead, autor: Ator): Lead => ({ id: x.novoId(), agente: de, ...d, situacao, abordagens: [], oportunidades: [], autor, criadoEm: x.agora, mudouEm: x.agora, pesquisadoEm: x.agora, conferidoEm: autor.tipo === 'humano' ? x.agora : null });
  const acharAbordagem = (l: Lead, id: string) => { const a = l.abordagens.find((y) => y.id === id); exige(a, 'Abordagem não encontrada.'); return a; };
  /** O sim vale para aquele destino: se ele muda, ou o lead sai da lista, pede de novo. */
  const encerraAprovacoes = (l: Lead, so: (canal: Canal) => boolean = () => true) => { const ids = l.abordagens.filter((a) => so(a.canal)).map((a) => a.aprovacao); n.aprovacoes = n.aprovacoes.map((a) => (ids.includes(a.id) && (a.situacao === 'pendente' || a.situacao === 'aprovada') ? { ...a, situacao: 'cancelada' } : a)); };
  const acharExecucao = (id: string) => { const e = n.execucoes.find((y) => y.id === id); exige(e?.situacao === 'rodando', 'Esta execução não está em andamento.'); return e; };
  const poeExecucao = (e: Execucao) => { n.execucoes = n.execucoes.map((y) => (y.id === e.id ? e : y)); };

  switch (c.tipo) {
    case 'enviarMensagem': {
      exige(ehComercial(c.agente), 'Este agente não tem conversa.'); if (!(ator.tipo === 'agente' && ator.id === 'manager')) dono(c.agente);
      const texto = longo(c.texto, 'Mensagem'); exige(texto, 'Escreva a mensagem antes de enviar.'); const id = x.novoId();
      n.mensagens = [...n.mensagens, { id, agente: c.agente, em: x.agora, autor: ator, texto }]; ap.registra('conversa.mensagem', `Mensagem na conversa com ${nomeComercial(c.agente)}`, { agente: c.agente }); return id;
    }
    case 'criarLead': {
      dono(c.agente); const d = dadosLead(c, c.agente), r = repetido(meus(c.agente), d); exige(!r, `Este negócio já está na lista: ${r?.nome}.`);
      const l = cria(c.agente, d, 'novo', ator); n.leads = [l, ...n.leads]; ap.registra('lead.criado', `Lead registrado: ${l.nome}. Origem: ${ORIGENS[l.origem].toLowerCase()}`, refs(l)); return l.id;
    }
    case 'editarLead': {
      const l = acharLead(c.lead), d = dadosLead(c, l.agente), r = repetido(meus(l.agente, l.id), d); exige(!r, `Este negócio já está na lista: ${r?.nome}.`);
      encerraAprovacoes(l, (canal) => destinoDe(l, canal) !== destinoDe(d, canal)); poe({ ...l, ...d, conferidoEm: ator.tipo === 'humano' ? x.agora : null }); ap.registra('lead.editado', `Lead alterado: ${d.nome}`, refs(l)); return l.id;
    }
    case 'conferirLead': { const l = acharLead(c.lead); exige(!l.conferidoEm, 'Este lead já foi conferido.'); poe({ ...l, conferidoEm: x.agora }); ap.registra('lead.conferido', `Dados conferidos: ${l.nome}`, refs(l)); return l.id; }
    case 'apagarLead': { // pedido de exclusão (LGPD): some tudo que identifica o negócio, inclusive do histórico
      const l = acharLead(c.lead); encerraAprovacoes(l); const vazio = { nome: 'Dados apagados', segmento: '', cidade: '', estado: '', site: '', instagram: '', telefone: '', email: '', whatsapp: '', endereco: '', necessidade: '', justificativa: '', mensagem: '', observacoes: '', provas: [], abordagens: [], oportunidades: [], apagado: true };
      n.aprovacoes = n.aprovacoes.map((a) => (a.lead === l.id ? { ...a, titulo: 'Abordagem apagada', detalhe: '', dados: {} } : a)); n.registros = n.registros.map((r) => (r.lead === l.id ? { ...r, texto: 'Registro de um lead apagado' } : r));
      n.execucoes = n.execucoes.map((e) => (e.leads.includes(l.id) || e.recusados.some((r) => r.startsWith(`${l.nome}:`)) ? { ...e, recusados: e.recusados.filter((r) => !r.startsWith(`${l.nome}:`)), fontes: e.fontes.filter((f) => !(l.provas ?? []).some((p) => p.url === f) || f === l.fonte) } : e));
      poe({ ...l, ...vazio, situacao: 'descartado' }); ap.registra('lead.apagado', 'Dados de um lead apagados', refs(l)); return l.id;
    }
    case 'avaliarLead': {
      const l = acharLead(c.lead); exige(Object.hasOwn(SITUACOES_LEAD, c.situacao), 'Situação desconhecida.'); exige(l.situacao !== c.situacao, 'O lead já está nesta situação.');
      if (c.situacao === 'qualificado') exige(l.justificativa, 'Escreva a justificativa antes de qualificar.'); if (c.situacao === 'descartado') encerraAprovacoes(l);
      poe({ ...l, situacao: c.situacao }); ap.registra('lead.avaliado', `${SITUACOES_LEAD[c.situacao]}: ${l.nome}${c.motivo?.trim() ? `. Motivo: ${longo(c.motivo, 'Motivo')}` : ''}`, refs(l)); return l.id;
    }
    case 'criarOportunidade': {
      const l = acharLead(c.lead); exige(l.situacao === 'qualificado', 'Qualifique o lead antes de abrir uma oportunidade.'); const id = x.novoId(), titulo = curto(c.titulo, 'Oportunidade');
      poe({ ...l, oportunidades: [{ id, titulo, proximoPasso: longo(c.proximoPasso, 'Próximo passo'), etapa: 'aberta', em: x.agora, mudouEm: x.agora }, ...l.oportunidades] }); ap.registra('oportunidade.criada', `Oportunidade aberta: ${titulo}, ${l.nome}`, refs(l)); return id;
    }
    case 'moverOportunidade': {
      const l = acharLead(c.lead), o = l.oportunidades.find((y) => y.id === c.oportunidade); exige(o, 'Oportunidade não encontrada.'); exige(Object.hasOwn(ETAPAS, c.etapa) && c.etapa !== o.etapa, 'Escolha outra etapa.');
      poe({ ...l, oportunidades: l.oportunidades.map((y) => (y.id === o.id ? { ...y, etapa: c.etapa, mudouEm: x.agora } : y)) }); ap.registra('oportunidade.movida', `Oportunidade, ${ETAPAS[c.etapa].toLowerCase()}: ${o.titulo}, ${l.nome}`, refs(l)); return o.id;
    }
    case 'prepararAbordagem': {
      const l = acharLead(c.lead); exige(l.situacao !== 'descartado', 'Este lead foi descartado.'); exige(Object.hasOwn(CANAIS, c.canal), 'Canal desconhecido.'); const destino = destinoDe(l, c.canal); exige(destino, `Este lead não tem ${c.canal === 'presencial' ? 'cidade' : c.canal === 'email' ? 'e-mail' : c.canal === 'instagram' ? 'Instagram' : 'telefone'} registrado.`);
      const mensagem = longo(c.mensagem, 'Mensagem'); exige(mensagem, 'Escreva a mensagem da abordagem.'); const id = x.novoId();
      const aprovacao = ap.pedir('mensagem-externa', `Abordar ${l.nome} por ${CANAIS[c.canal]}`.slice(0, 140), `Para: ${destino}\n\n${mensagem}`, { canal: c.canal, destino, mensagem }, l);
      poe({ ...l, abordagens: [{ id, canal: c.canal, destino, mensagem, em: x.agora, autor: ator, aprovacao }, ...l.abordagens] }); return id;
    }
    case 'registrarEnvio': {
      const l = acharLead(c.lead), a = acharAbordagem(l, c.abordagem), p = n.aprovacoes.find((y) => y.id === a.aprovacao); exige(p?.situacao === 'aprovada', 'Só dá para registrar o envio de uma abordagem aprovada.');
      n.aprovacoes = n.aprovacoes.map((y) => (y.id === p.id ? { ...y, situacao: 'usada' } : y)); poe({ ...l, abordagens: l.abordagens.map((y) => (y.id === a.id ? { ...y, enviadaEm: x.agora } : y)) });
      ap.registra('abordagem.enviada', `Abordagem enviada pela pessoa, por ${CANAIS[a.canal]}: ${l.nome}`, { ...refs(l), aprovacao: p.id }); return a.id;
    }
    case 'registrarResposta': {
      const l = acharLead(c.lead), a = acharAbordagem(l, c.abordagem); exige(a.enviadaEm, 'Registre o envio antes da resposta.'); const texto = longo(c.resposta, 'Resposta'); exige(texto, 'Escreva o que o lead respondeu.');
      poe({ ...l, abordagens: l.abordagens.map((y) => (y.id === a.id ? { ...y, resposta: { texto, em: x.agora } } : y)) }); ap.registra('abordagem.respondida', `Resposta registrada: ${l.nome}`, refs(l)); return a.id;
    }
    case 'entregarMissao': {
      const t = ap.acharTarefa(c.tarefa); exige(ehComercial(t.agente), 'Esta tarefa não é de um agente comercial.'); const de = t.agente; dono(de); exige(t.status !== 'cancelada', 'A missão está cancelada.');
      exige(Object.hasOwn(FORMATOS, c.formato), 'Escolha resultado ou relatório.'); exige(c.anexos.length <= 20, 'Use até 20 arquivos ou links.'); const informacoes = longo(c.informacoes, 'Informações coletadas'); exige(informacoes, 'Preencha: Informações coletadas.');
      const l = n.leads.filter((y) => y.missao === t.id && y.agente === de), id = x.novoId();
      n.entregas = [{ id, agente: de, tarefa: t.id, missao: t.titulo, formato: c.formato, em: x.agora, autor: ator, encontrados: l.length, qualificados: l.filter((y) => y.situacao === 'qualificado').length, informacoes, observacoes: longo(c.observacoes, 'Observações'), pendencias: longo(c.pendencias, 'Pendências'), anexos: c.anexos.map((y) => longo(y, 'Arquivo')).filter(Boolean), consolidacao: null }, ...n.entregas];
      ap.registra('entrega.registrada', `${FORMATOS[c.formato]} entregue: ${t.titulo}`, { agente: de, tarefa: t.id, projeto: t.projeto ?? undefined }); return id;
    }
    case 'consolidar': {
      const ids = [...new Set(c.entregas)], l = ids.map((y) => { const e = n.entregas.find((z) => z.id === y); exige(e, 'Entrega não encontrada.'); exige(!e.consolidacao, 'Uma das entregas já foi consolidada.'); return e; }); exige(l.length, 'Escolha ao menos uma entrega.');
      const id = x.novoId(), titulo = curto(c.titulo, 'Título'), texto = longo(c.texto, 'Resumo'); exige(texto, 'Preencha: Resumo.');
      n.consolidacoes = [{ id, titulo, texto, em: x.agora, autor: ator, entregas: ids }, ...n.consolidacoes]; n.entregas = n.entregas.map((y) => (ids.includes(y.id) ? { ...y, consolidacao: id } : y));
      ap.registra('entregas.consolidadas', `Entregas consolidadas: ${titulo}`, { agente: 'manager' }); for (const a of COMERCIAIS) if (l.some((e) => e.agente === a)) ap.registra('entregas.consolidadas', `Entrega incluída em: ${titulo}`, { agente: a }); return id;
    }
    case 'iniciarRotina': {
      exige(ehComercial(c.agente), 'Este agente não é comercial.'); const { dia } = agoraNoBrasil(x.agora), e = n.execucoes.find((y) => y.agente === c.agente && y.dia === dia), nao = impedimento(e, x.agora, c.manual); exige(!nao, nao ?? '');
      const y: Execucao = { id: e?.id ?? x.novoId(), agente: c.agente, dia, situacao: 'rodando', tentativas: (e?.tentativas ?? 0) + 1, inicio: x.agora, fim: null, erro: null, contagem: null, leads: [], fontes: [], recusados: [], locais: [], vistos: [] };
      if (e) poeExecucao(y); else n.execucoes = [y, ...n.execucoes]; ap.registra('rotina.iniciada', `Pesquisa diária iniciada: ${nomeComercial(c.agente)}, tentativa ${y.tentativas}`, { agente: c.agente }); return y.id;
    }
    case 'concluirRotina': {
      const e = acharExecucao(c.execucao), k: Contagem = { pesquisados: c.achados.length + c.recusados.length, qualificados: 0, descartados: c.recusados.length, novos: 0, atualizados: 0, repetidos: 0, semTelefone: 0, analisar: 0 }, ids: string[] = [];
      for (const a of c.achados) {
        const { qualificado, nivel, provas, ...resto } = a, d = dadosLead({ email: '', observacoes: '', origem: 'busca', ...resto, missao: null }, e.agente), r = n.leads.find((y) => y.agente === e.agente && y.fonte.split('\n').includes(d.fonte)) ?? repetido(meus(e.agente), d);
        if (r?.apagado) { k.repetidos++; continue; }
        if (r) { // já conhecido: só completa o que faltava, nunca troca o que a pessoa conferiu
          const falta = (['site', 'instagram', 'telefone', 'whatsapp', 'email', 'endereco'] as const).filter((y) => !r[y] && d[y]); if (falta.length && !ids.includes(r.id)) { poe({ ...r, ...Object.fromEntries(falta.map((y) => [y, d[y]])), fonte: r.fonte.split('\n').includes(d.fonte) ? r.fonte : `${r.fonte}\n${d.fonte}`.slice(0, 1000), provas: [...(r.provas ?? []), ...(provas ?? []).filter((p) => falta.some((y) => y === p.campo))], pesquisadoEm: x.agora, conferidoEm: null }); ids.push(r.id); k.atualizados++; } else k.repetidos++; continue;
        }
        if (qualificado) exige(d.necessidade && d.justificativa && d.mensagem, `Faltam necessidade, justificativa ou mensagem em: ${d.nome}.`);
        const situacao: SituacaoLead = qualificado ? 'qualificado' : nivel ? 'novo' : 'descartado', l: Lead = { ...cria(e.agente, d, situacao, { tipo: 'agente', id: e.agente }), ...(nivel ? { nivel } : {}), ...(provas ? { provas } : {}) }; n.leads = [l, ...n.leads]; ids.push(l.id); k.novos++; if (situacao === 'novo') k.analisar!++; else k[qualificado ? 'qualificados' : 'descartados']++; if (!l.telefone && !l.whatsapp) k.semTelefone++;
      }
      poeExecucao({ ...e, situacao: 'concluida', fim: x.agora, contagem: k, leads: ids, fontes: [...new Set(c.fontes)].slice(0, 200), recusados: c.recusados.slice(0, 100), locais: c.locais ?? [], vistos: (c.vistos ?? []).slice(0, 400) });
      ap.registra('rotina.concluida', `Pesquisa diária concluída: ${nomeComercial(e.agente)}, ${k.novos} novos, ${k.qualificados} qualificados`, { agente: e.agente }); return e.id;
    }
    case 'falharRotina': { const e = acharExecucao(c.execucao), erro = longo(c.erro, 'Erro').slice(0, 1000) || 'Falha sem detalhe.'; poeExecucao({ ...e, situacao: 'falha', fim: x.agora, erro }); ap.registra('rotina.falhou', `Pesquisa diária falhou: ${nomeComercial(e.agente)}. ${erro}`, { agente: e.agente }); return e.id; }
  }
}
