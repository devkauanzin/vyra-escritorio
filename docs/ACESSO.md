# Acesso sem login

Não há usuário nem senha. Existe uma chave longa, guardada só no servidor, e um link pessoal que a contém:

```
https://<endereço do escritório>/#chave=<a chave>
```

Abrir o link autoriza aquele aparelho por 180 dias. O endereço normal, sem a chave, mostra só o escritório vazio e um campo para colar o link.

## Configurar

1. Gere a chave: `openssl rand -hex 32`. Menos de 32 caracteres é recusado.
2. Guarde em `VYRA_CHAVE`, nas variáveis de ambiente da Vercel, como segredo. Nunca no código.
3. Faça uma nova publicação e abra o link em cada aparelho.

**Sem `VYRA_CHAVE`, tudo fica fechado**, inclusive para o dono. A pesquisa das 7h continua, porque usa `CRON_SECRET`.

## Como funciona

- O que vem depois do `#` não é enviado na abertura da página, então não aparece nos registros de acesso do servidor. O aplicativo tira a chave do endereço antes de qualquer outra coisa e a envia uma vez.
- O servidor responde com uma sessão num cookie `HttpOnly`, `Secure` e `SameSite=Strict`: a página não consegue ler. O banco guarda só o resumo da sessão.
- **Toda porta confere a sessão no servidor, a cada chamada**: `estado`, `pesquisar`, `manager`, `memoria` e a lista de aparelhos. As conferências ficam em `protege`, em `servidor/api.ts`. Um teste confere que toda função publicada passa por ali.
- Chamadas de outro site são recusadas. Dez chaves erradas em 15 minutos travam aquele endereço de internet.

## Tirar o acesso

| Situação | O que fazer |
|---|---|
| Aparelho perdido | Sincronização e acesso, Remover. Vale na chamada seguinte |
| Não sei quem está dentro | Remover todos os outros |
| O link vazou | Trocar `VYRA_CHAVE` e publicar. Todos perdem o acesso |

## Endereço de teste

- Fica atrás do login da Vercel e usa uma `VYRA_CHAVE` própria, que vale só para aquele ramo.
- Grava numa pasta separada (`teste-<versão>`). O código de teste nunca abre a pasta da produção.
- A pesquisa traz só negócios inventados, e os tetos de gravação são menores, porque a cota é da conta inteira.

## Limitações

1. **Quem tem o link entra.** Ele vale como uma chave de casa: não prova quem é a pessoa. O histórico mostra "Você" para qualquer aparelho autorizado.
2. **Todos os aparelhos podem tudo**, inclusive remover os outros. Não há níveis de acesso.
3. **Remover um aparelho não apaga o que ele já baixou enquanto estiver sem internet.** Na próxima vez que falar com o servidor, a cópia é apagada, menos o que ainda não foi enviado e os dados de antes do servidor existir.
4. **O bloqueio de tentativas é por instância do servidor.** Ele reduz abuso; a segurança vem do tamanho da chave.
5. **O link fica no aplicativo por onde foi enviado.** Prefira um gerenciador de senhas e apague a mensagem depois.
6. **No iPhone, o aplicativo instalado não aproveita a entrada do Safari.** Cole o link uma vez nele.
7. O modelo 3D, os textos do aplicativo e o código são públicos. Os dados não.
