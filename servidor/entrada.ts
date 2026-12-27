import { criarApi } from './api';
import { depositoBlob } from './deposito';
import { criarPesquisador } from './pesquisa/pesquisador';
import { redeReal } from './pesquisa/rede';

/** Liga o servidor às peças da Vercel. Sem o banco ou sem a senha, ele responde "não configurada" e o aplicativo segue local. */
const e = process.env, deposito = e.BLOB_STORE_ID || e.BLOB_READ_WRITE_TOKEN ? depositoBlob(e.VERCEL_ENV === 'production' ? 'producao' : 'teste') : null;
const arquivos = deposito && { ler: async (n: string) => (await deposito.ler(`vyra-studio-prospect-${n}.json`))?.texto ?? null, gravar: (n: string, t: string) => deposito.trocar(`vyra-studio-prospect-${n}.json`, t) };
const api = criarApi({
  senha: e.VYRA_SENHA, segredoDoRelogio: e.CRON_SECRET, producao: e.VERCEL_ENV === 'production', pesquisador: criarPesquisador(redeReal, { arquivos }),
  deposito,
});
export const entrar = api.entrar, estado = api.estado, pesquisar = api.pesquisar, rotinaVyra = api.rotina('vyra-prospect'), rotinaStudio = api.rotina('vyra-studio-prospect');
