// ═══════════════════════════════════════════════════════════════
// ProspectaImóvel — Netlify Function: Google Places API Proxy
// Mantém a API key segura no servidor (env var)
// ═══════════════════════════════════════════════════════════════

const fetch = require('node-fetch');

const API_KEY = process.env.GOOGLE_PLACES_API_KEY;

// Rate limiting simples (por IP, em memória)
const rateLimit = {};
const RATE_LIMIT_WINDOW = 60000; // 1 minuto
const RATE_LIMIT_MAX = 15;       // máx 15 requests/minuto

function checkRateLimit(ip) {
  const now = Date.now();
  if (!rateLimit[ip] || now - rateLimit[ip].start > RATE_LIMIT_WINDOW) {
    rateLimit[ip] = { start: now, count: 1 };
    return true;
  }
  rateLimit[ip].count++;
  return rateLimit[ip].count <= RATE_LIMIT_MAX;
}

// Headers CORS
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

exports.handler = async (event) => {
  // Preflight CORS
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Método não permitido. Use POST.' }),
    };
  }

  // Verificar API key configurada
  if (!API_KEY) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'API key não configurada. Configure GOOGLE_PLACES_API_KEY nas variáveis de ambiente do Netlify.',
      }),
    };
  }

  // Rate limiting
  const clientIp = event.headers['x-forwarded-for'] || event.headers['client-ip'] || 'unknown';
  if (!checkRateLimit(clientIp)) {
    return {
      statusCode: 429,
      headers,
      body: JSON.stringify({ error: 'Muitas requisições. Aguarde 1 minuto.' }),
    };
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const { action } = body;

    // ─── ACTION: SEARCH ───
    // Busca agências imobiliárias em uma região
    if (action === 'search') {
      const { query } = body;
      if (!query || query.trim().length < 3) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Query de busca inválida (mínimo 3 caracteres).' }),
        };
      }

      const searchText = `imobiliárias em ${query.trim()}`;

      // Usar Text Search (New) — retorna resultados mais ricos
      const url = new URL('https://places.googleapis.com/v1/places:searchText');

      const response = await fetch(url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': API_KEY,
          'X-Goog-FieldMask': [
            'places.id',
            'places.displayName',
            'places.formattedAddress',
            'places.nationalPhoneNumber',
            'places.internationalPhoneNumber',
            'places.websiteUri',
            'places.googleMapsUri',
            'places.rating',
            'places.userRatingCount',
            'places.businessStatus',
            'places.types',
          ].join(','),
        },
        body: JSON.stringify({
          textQuery: searchText,
          languageCode: 'pt-BR',
          maxResultCount: 20,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error('[Places API] Search error:', response.status, errText);
        return {
          statusCode: response.status,
          headers,
          body: JSON.stringify({
            error: `Erro na API do Google (${response.status}). Verifique sua API key e se a Places API (New) está ativada.`,
            details: errText,
          }),
        };
      }

      const data = await response.json();
      const places = (data.places || []).map(normalizePlace);

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ results: places, count: places.length }),
      };
    }

    // ─── ACTION: DETAILS ───
    // Busca detalhes extras de um place específico
    if (action === 'details') {
      const { placeId } = body;
      if (!placeId) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'placeId é obrigatório.' }),
        };
      }

      const url = `https://places.googleapis.com/v1/places/${placeId}`;

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-Goog-Api-Key': API_KEY,
          'X-Goog-FieldMask': [
            'id',
            'displayName',
            'formattedAddress',
            'nationalPhoneNumber',
            'internationalPhoneNumber',
            'websiteUri',
            'googleMapsUri',
            'rating',
            'userRatingCount',
            'businessStatus',
            'types',
            'currentOpeningHours',
            'reviews',
          ].join(','),
        },
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error('[Places API] Details error:', response.status, errText);
        return {
          statusCode: response.status,
          headers,
          body: JSON.stringify({ error: `Erro ao buscar detalhes (${response.status}).` }),
        };
      }

      const place = await response.json();
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ result: normalizePlace(place) }),
      };
    }

    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Action inválida. Use: search, details.' }),
    };

  } catch (err) {
    console.error('[Places Proxy] Error:', err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Erro interno no servidor.' }),
    };
  }
};

// ─── Normalizar dados do Google Places (New API) para nosso formato ───
function normalizePlace(place) {
  return {
    id: place.id || null,
    nome: place.displayName?.text || 'Sem nome',
    endereco: place.formattedAddress || 'Endereço não disponível',
    telefone: place.nationalPhoneNumber || place.internationalPhoneNumber || null,
    site: place.websiteUri || null,
    googleMapsUrl: place.googleMapsUri || null,
    avaliacao: place.rating || null,
    totalAvaliacoes: place.userRatingCount || 0,
    status: place.businessStatus || 'UNKNOWN',
    tipos: place.types || [],
    horarios: place.currentOpeningHours?.weekdayDescriptions || null,
    // Campos que serão detectados pelo AnalysisEngine
    instagram: null,   // Google Places não retorna Instagram
    usaVideo: false,   // Será inferido pela análise
  };
}
