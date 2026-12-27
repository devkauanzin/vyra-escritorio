import { useRef, useState } from 'react';
import type { Operacao } from '../../dominio/operacao';
import { Registros, Voltar } from '../comum';
import { armazem } from '../dados';
import type { T } from '../App';

export function Historico({ o, titulo }: { o: Operacao; titulo: T }) {
  const arquivo = useRef<HTMLInputElement>(null), [aviso, setAviso] = useState(''), [novo, setNovo] = useState<string | null>(null);
  const salvar = () => { const u = URL.createObjectURL(new Blob([armazem.copia()], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = `vyra-${new Date().toLocaleDateString('sv')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); };
  return (
    <><Voltar para="" texto="Escritório" /><h1 ref={titulo} tabIndex={-1}>Histórico</h1><p className="descricao">Cada mudança fica registrada com autor e horário. Não dá para editar nem apagar por aqui.</p>
      <Registros itens={o.registros} />
      <h2>Cópia de segurança</h2><p className="nota">Os dados ficam só neste aparelho. Limpar os dados do navegador apaga tudo: guarde uma cópia de vez em quando. O arquivo inclui os dados de clientes.</p>
      <div className="acoes"><button className="botao vazado" onClick={salvar}>Baixar cópia</button><button className="botao vazado" onClick={() => arquivo.current!.click()}>Restaurar cópia</button></div>
      <input ref={arquivo} type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setNovo(await f.text()); setAviso(''); } }} />
      {novo !== null && <section className="decisao"><p>Restaurar troca tudo que está neste aparelho pelo conteúdo do arquivo.</p><div className="acoes"><button className="botao" onClick={() => { const r = armazem.restaurar(novo); setNovo(null); setAviso(r.ok ? 'Cópia restaurada.' : r.erro); }}>Substituir os dados</button><button className="botao vazado" onClick={() => setNovo(null)}>Cancelar</button></div></section>}
      <p className="retorno" role="status">{aviso}</p></>
  );
}
