import { criarApi } from './api';
import { depositoBlob } from './deposito';
import { criarPesquisador } from './pesquisa/pesquisador';
import { redeReal } from './pesquisa/rede';

/** Liga o servidor às peças da Vercel. Sem o banco ou sem a senha, ele responde "não configurada" e o aplicativo segue local. */
const e = process.env, api = criarApi({
  senha: e.VYRA_SENHA, segredoDoRelogio: e.CRON_SECRET, producao: e.VERCEL_ENV === 'production', pesquisador: criarPesquisador(redeReal),
  deposito: e.BLOB_STORE_ID || e.BLOB_READ_WRITE_TOKEN ? depositoBlob(e.VERCEL_ENV === 'production' ? 'producao' : 'teste') : null,
});
export const entrar = api.entrar, estado = api.estado, pesquisar = api.pesquisar, rotinaVyra = api.rotina('vyra-prospect'), rotinaStudio = api.rotina('vyra-studio-prospect');
