# ProspectaImóvel — Guia de Deploy

## Arquitetura

```
prospecta-imovel/
├── netlify.toml              ← Config do Netlify (build + redirects)
├── package.json              ← Dependências (node-fetch)
├── public/
│   └── index.html            ← Frontend completo (HTML/CSS/JS)
└── netlify/
    └── functions/
        └── places.js         ← Serverless proxy (Google Places API)
```

**Fluxo de dados:**
```
[Navegador] → /api/places → [Netlify Function] → Google Places API (New)
                                    ↑
                            API Key segura aqui
                          (variável de ambiente)
```

---

## Passo a Passo

### 1. Criar projeto no Google Cloud

1. Acesse: https://console.cloud.google.com/
2. Crie um novo projeto (ex: "ProspectaImovel")
3. Ative a **Places API (New)**:
   - Menu lateral → APIs e Serviços → Biblioteca
   - Busque "Places API (New)"
   - Clique em **Ativar**
4. Crie uma API Key:
   - APIs e Serviços → Credenciais
   - Criar credencial → Chave de API
   - **IMPORTANTE:** Restrinja a chave:
     - Restrições de API → Selecione "Places API (New)"
     - Restrições de aplicativo → "Nenhuma" (ou por IP se quiser)
   - Copie a chave gerada

### 2. Subir para o GitHub

```bash
cd prospecta-imovel
git init
git add .
git commit -m "ProspectaImóvel v2 — Google Places API"
git remote add origin https://github.com/SEU_USER/prospecta-imovel.git
git push -u origin main
```

### 3. Deploy no Netlify

1. Acesse: https://app.netlify.com/
2. **Add new site** → Import an existing project → GitHub
3. Selecione o repositório `prospecta-imovel`
4. Configurações de build:
   - **Build command:** `npm install` (ou deixe vazio, o Netlify detecta)
   - **Publish directory:** `public`
   - **Functions directory:** `netlify/functions`
5. Clique em **Deploy site**

### 4. Configurar a API Key (variável de ambiente)

1. No painel do Netlify: **Site settings** → **Environment variables**
2. Adicione:
   - **Key:** `GOOGLE_PLACES_API_KEY`
   - **Value:** Cole sua chave da API do Google
3. Clique em **Save**
4. Faça um novo deploy: **Deploys** → **Trigger deploy** → **Deploy site**

### 5. Testar

- Acesse seu site (ex: `https://prospecta-imovel.netlify.app`)
- O banner no topo deve mostrar: 🟢 **API Ativa**
- Pesquise "São João de Meriti, RJ" — os resultados serão reais do Google

---

## Custos

| Recurso | Plano Gratuito |
|---------|---------------|
| Google Places API | US$ 200/mês de crédito (~5.000+ buscas) |
| Netlify Hosting | Gratuito (100 GB bandwidth) |
| Netlify Functions | 125.000 invocações/mês grátis |

Para uso pessoal, você provavelmente não vai gastar nada.

---

## Modo Demonstração (Fallback)

Se a API key não estiver configurada ou der erro, o app automaticamente
entra no **Modo Demonstração** com dados simulados. O banner muda para
amarelo avisando. Assim, o app sempre funciona — mesmo sem a API.

---

## Segurança

- ✅ API key fica APENAS no servidor (Netlify Function)
- ✅ Frontend não tem acesso à chave
- ✅ Rate limiting no proxy (15 req/min por IP)
- ✅ Sanitização XSS em toda renderização
- ✅ Validação de input no servidor

---

## Dados retornados pela API

Para cada agência, o Google Places retorna:
- ✅ **Nome real** da empresa
- ✅ **Endereço completo** verificado
- ✅ **Telefone real**
- ✅ **Site** (se cadastrado)
- ✅ **Avaliação** (nota + quantidade)
- ✅ **Link do Google Maps**
- ✅ **Status** (aberto/fechado)
- ❌ **Instagram** — Google não fornece (inferido como ausente)
- ❌ **Vídeo** — Google não fornece (inferido como ausente)

Os campos que o Google não fornece (Instagram, vídeo) são tratados
como "ausência" pelo AnalysisEngine, o que gera mais oportunidades
de prospecção — que é exatamente o objetivo.
