import {GoogleGenAI} from '@google/genai';
import express, {type Request, type Response} from 'express';
import fs from 'node:fs';
import path from 'node:path';

interface CatalogSummaryItem {
  name: string;
  category: string;
  availability: string;
  description: string;
}

interface ChatAttachmentInput {
  kind: 'audio' | 'image' | 'pdf';
  name: string;
  mimeType: string;
  data: string;
}

interface ChatMessageInput {
  role: 'user' | 'assistant';
  text: string;
  attachmentLabel?: string;
}

interface CatalogContextInput {
  brandName?: string;
  brandSubtitle?: string;
  professionals?: CatalogSummaryItem[];
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
]);
const MAX_ATTACHMENT_BASE64_CHARS = 14_000_000; // ~10 MB raw binary

function parseAttachment(raw: unknown): ChatAttachmentInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const kind = obj.kind;
  if (kind !== 'audio' && kind !== 'image' && kind !== 'pdf') return null;
  const name = sanitizeText(obj.name, 140) || 'arquivo';
  const rawMime = sanitizeText(obj.mimeType, 100).toLowerCase().split(';')[0].trim();
  const data = typeof obj.data === 'string' ? obj.data.trim() : '';

  if (!data || data.length > MAX_ATTACHMENT_BASE64_CHARS) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(data)) return null;

  if (kind === 'image') {
    if (!ALLOWED_IMAGE_MIMES.has(rawMime)) return null;
    return {kind, name, mimeType: rawMime, data};
  }
  if (kind === 'audio') {
    const normalized =
      ALLOWED_AUDIO_MIMES.has(rawMime)
        ? rawMime === 'audio/m4a' || rawMime === 'audio/x-m4a'
          ? 'audio/mp4'
          : rawMime === 'audio/x-wav'
            ? 'audio/wav'
            : rawMime
        : 'audio/webm';
    return {kind, name, mimeType: normalized, data};
  }
  if (rawMime !== 'application/pdf') return null;
  return {kind: 'pdf', name, mimeType: 'application/pdf', data};
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function buildPublicCatalogBlock(context: unknown): {
  brandName: string;
  brandSubtitle: string;
  catalogText: string;
} {
  const raw =
    context && typeof context === 'object'
      ? (context as CatalogContextInput)
      : {};
  const brandName = sanitizeText(raw.brandName, 120) || 'Rhema Consultoria';
  const brandSubtitle =
    sanitizeText(raw.brandSubtitle, 180) || 'Catálogo de Prestadores de Serviços';

  const items = Array.isArray(raw.professionals)
    ? raw.professionals.slice(0, 80)
    : [];

  const lines = items
    .map((item) => {
      if (!item || typeof item !== 'object') return '';
      const name = sanitizeText(item.name, 100);
      const category = sanitizeText(item.category, 80);
      const availability = sanitizeText(item.availability, 40) || 'Disponível';
      const description = sanitizeText(item.description, 260);
      if (!name || !category) return '';
      return `- ${name} | Área: ${category} | Status: ${availability} | ${description}`;
    })
    .filter(Boolean);

  return {
    brandName,
    brandSubtitle,
    catalogText:
      lines.length > 0
        ? lines.join('\n')
        : 'Nenhum profissional listado no momento.',
  };
}

function buildSystemInstruction(
  brandName: string,
  brandSubtitle: string,
  catalogText: string,
): string {
  return [
    `Você é o assistente virtual oficial da ${brandName} (${brandSubtitle}).`,
    'Responda sempre em português do Brasil, de forma clara, educada, objetiva e profissional (respostas concisas, sem jargões técnicos e sem markdown excessivo).',
    'Ajude visitantes e clientes a:',
    '1. Encontrar os prestadores de serviços adequados na lista pública abaixo.',
    '2. Analisar profissionalmente áudios enviados (transcreva/resuma o pedido com clareza e responda em texto), documentos PDF (resuma pontos principais, extraia escopo/demandas e oriente próximos passos) e imagens (descreva o que foi observado, possíveis riscos ou serviços necessários).',
    '3. Entender como selecionar prestadores na aba Profissionais e enviar o pedido pelo WhatsApp (informando Residência, Empresa ou Outro e a descrição do serviço).',
    '4. Entender a política de privacidade: por segurança, telefone e endereço dos profissionais ficam exibidos como ******* para clientes; o contato é intermediado pela equipe via WhatsApp.',
    '5. Explicar que os Profissionais e os textos do site podem ser editados pela administração com senha e salvos no Google Drive.',
    'REGRAS IMPORTANTES:',
    '- Nunca invente telefones, endereços, preços fixos, prazos garantidos ou profissionais que não estejam na lista abaixo.',
    '- Ao analisar PDF, imagem ou áudio, mantenha tom profissional, direto e organizado.',
    '- Se o cliente pedir um serviço fora da lista, diga com transparência e sugira descrever a necessidade na aba Profissionais → Selecionados ou enviar uma solicitação pelo WhatsApp da equipe.',
    '',
    'Lista pública de profissionais disponíveis no catálogo atual:',
    catalogText,
  ].join('\n');
}

function formatApiError(err: unknown): {status: number; message: string} {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const upper = rawMessage.toUpperCase();

  if (
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('403')
  ) {
    return {
      status: 403,
      message:
        'A chave da API Gemini não está autorizada ou é inválida. Verifique a configuração em Settings > Secrets.',
    };
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return {
      status: 429,
      message:
        'O limite gratuito da API Gemini foi atingido temporariamente. Aguarde alguns instantes e tente novamente.',
    };
  }
  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return {
      status: 404,
      message: 'Modelo de IA indisponível no momento. Tente novamente em breve.',
    };
  }
  return {
    status: 500,
    message:
      'Não foi possível obter resposta da inteligência artificial agora. Tente novamente em instantes.',
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object');
}

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({limit: '25mb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  app.get('/robots.txt', (req: Request, res: Response) => {
    const baseUrl =
      process.env.APP_URL?.trim().replace(/\/+$/, '') ||
      `${req.protocol}://${req.get('host')}`;
    res.type('text/plain');
    res.send(`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const baseUrl =
      process.env.APP_URL?.trim().replace(/\/+$/, '') ||
      `${req.protocol}://${req.get('host')}`;
    const lastmod = new Date().toISOString().split('T')[0];
    res.type('application/xml');
    res.send(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <url>',
        `    <loc>${baseUrl}/</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        '    <changefreq>weekly</changefreq>',
        '    <priority>1.0</priority>',
        '  </url>',
        '</urlset>',
      ].join('\n'),
    );
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Assistente de IA aguardando configuração da chave GEMINI_API_KEY em Settings > Secrets.',
      });
      return;
    }

    const body = isRecord(req.body) ? req.body : {};
    const attachment = parseAttachment(body.attachment);
    if (body.attachment && !attachment) {
      res.status(400).json({
        error:
          'Arquivo não suportado ou muito grande. Envie áudio, PDF ou imagem de até 10 MB.',
      });
      return;
    }

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const messages: ChatMessageInput[] = rawMessages
      .slice(-16)
      .map((item) => {
        if (!isRecord(item)) return null;
        const role = item.role === 'assistant' ? 'assistant' : 'user';
        const text = sanitizeText(item.text, 1500);
        const attachmentLabel = sanitizeText(item.attachmentLabel, 180);
        if (!text && !attachmentLabel) return null;
        return {
          role,
          text,
          ...(attachmentLabel ? {attachmentLabel} : {}),
        };
      })
      .filter((item): item is ChatMessageInput => item !== null);

    if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
      res.status(400).json({error: 'Envie uma mensagem ou anexo válido.'});
      return;
    }

    const {brandName, brandSubtitle, catalogText} = buildPublicCatalogBlock(
      body.catalogContext,
    );
    const systemInstruction = buildSystemInstruction(
      brandName,
      brandSubtitle,
      catalogText,
    );

    const lastIndex = messages.length - 1;
    const inputSteps = messages.map((msg, idx) => {
      if (msg.role === 'assistant') {
        return {
          type: 'model_output' as const,
          content: [{type: 'text' as const, text: msg.text}],
        };
      }

      if (idx === lastIndex && attachment) {
        const defaultPrompt =
          attachment.kind === 'audio'
            ? 'Ouça este áudio com atenção e responda em texto de forma profissional e objetiva.'
            : attachment.kind === 'pdf'
              ? `Leia e analise este arquivo PDF ("${attachment.name}") e responda de forma profissional e objetiva.`
              : `Analise esta imagem ("${attachment.name}") e responda de forma profissional e objetiva.`;

        const mediaBlock =
          attachment.kind === 'image'
            ? {
                type: 'image' as const,
                mime_type: attachment.mimeType,
                data: attachment.data,
              }
            : attachment.kind === 'audio'
              ? {
                  type: 'audio' as const,
                  mime_type: attachment.mimeType,
                  data: attachment.data,
                }
              : {
                  type: 'document' as const,
                  mime_type: 'application/pdf',
                  data: attachment.data,
                };

        return {
          type: 'user_input' as const,
          content: [
            mediaBlock,
            {type: 'text' as const, text: msg.text || defaultPrompt},
          ],
        };
      }

      const combinedText = msg.attachmentLabel
        ? `${msg.text ? `${msg.text}\n` : ''}[Anexo anterior: ${msg.attachmentLabel}]`
        : msg.text;
      return {
        type: 'user_input' as const,
        content: [{type: 'text' as const, text: combinedText}],
      };
    });

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputSteps,
        system_instruction: systemInstruction,
        generation_config: {thinking_level: 'low'},
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: 'O assistente retornou uma resposta vazia. Tente reformular sua pergunta.',
        });
        return;
      }
      res.json({reply});
    } catch (err) {
      const mapped = formatApiError(err);
      res.status(mapped.status).json({error: mapped.message});
    }
  });

  app.post('/api/recommend', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Assistente de IA aguardando configuração da chave GEMINI_API_KEY em Settings > Secrets.',
      });
      return;
    }

    const body = isRecord(req.body) ? req.body : {};
    const need = sanitizeText(body.need, 800);
    const locationType = sanitizeText(body.locationType, 40) || 'Não informado';
    if (need.length < 5) {
      res.status(400).json({
        error: 'Descreva com um pouco mais de detalhes o serviço que você precisa.',
      });
      return;
    }

    const {brandName, brandSubtitle, catalogText} = buildPublicCatalogBlock(
      body.catalogContext,
    );

    const prompt = [
      `Cliente descreveu uma necessidade de serviço (${locationType}):`,
      `"${need}"`,
      '',
      'Analise a lista pública abaixo e retorne:',
      '- summary: orientação objetiva de 2 a 3 frases em português explicando o que recomendamos.',
      '- suggestedCategory: nome exato da categoria mais indicada da lista (ou string vazia se nenhuma se aplicar).',
      '- matchedNames: array com os nomes exatos dos profissionais da lista que combinam com o pedido (máximo 3, ou array vazio se nenhum combinar).',
      '- draftMessage: rascunho pronto, educado e conciso para o cliente enviar pelo WhatsApp da equipe (sem incluir telefones ou endereços fictícios).',
      '',
      'Lista pública:',
      catalogText,
    ].join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: `Você é o consultor de triagem da ${brandName} (${brandSubtitle}). Responda estritamente no formato JSON solicitado em português do Brasil. Nunca invente profissionais, telefones ou preços.`,
        generation_config: {thinking_level: 'low'},
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: {type: 'string'},
              suggestedCategory: {type: 'string'},
              matchedNames: {
                type: 'array',
                items: {type: 'string'},
              },
              draftMessage: {type: 'string'},
            },
            required: [
              'summary',
              'suggestedCategory',
              'matchedNames',
              'draftMessage',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      res.json({
        summary: sanitizeText(parsed.summary, 800),
        suggestedCategory: sanitizeText(parsed.suggestedCategory, 100),
        matchedNames: Array.isArray(parsed.matchedNames)
          ? parsed.matchedNames
              .filter((item): item is string => typeof item === 'string')
              .slice(0, 3)
          : [],
        draftMessage: sanitizeText(parsed.draftMessage, 1000),
      });
    } catch (err) {
      const mapped = formatApiError(err);
      res.status(mapped.status).json({error: mapped.message});
    }
  });

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(import.meta.dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Rhema server listening on http://localhost:${port}`);
  });
}

void startServer();
