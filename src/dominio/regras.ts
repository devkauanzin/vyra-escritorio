/** Regra de negócio não atendida. A mensagem é escrita para a pessoa ler. */
export class ErroOperacao extends Error {}
export function exige(c: unknown, m: string): asserts c { if (!c) throw new ErroOperacao(m); }
const LIMITE = { curto: 140, longo: 20000 };
export const curto = (t: string, campo: string) => { const x = t.trim(); exige(x, `Preencha: ${campo}.`); exige(x.length <= LIMITE.curto, `${campo}: use até ${LIMITE.curto} caracteres.`); return x; };
export const longo = (t: string, campo: string) => { const x = t.trim(); exige(x.length <= LIMITE.longo, `${campo}: texto longo demais.`); return x; };
