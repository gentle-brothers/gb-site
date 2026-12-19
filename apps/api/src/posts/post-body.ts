import sanitizeHtml from 'sanitize-html';

/**
 * 글 본문은 에디터가 만든 HTML이다. 서버는 허용한 태그와 속성만 남기고 나머지는 지운다(XSS 방지).
 * 글자색은 `#rrggbb`만, 정렬은 left/center/right만 허용한다.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'strong', 'em', 'u', 's', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'hr',
    'span', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'colgroup', 'col',
  ],
  allowedAttributes: {
    '*': ['style'],
    a: ['href'],
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
  },
  allowedStyles: {
    '*': {
      color: [/^#[0-9a-f]{6}$/i],
      'text-align': [/^(left|center|right)$/],
    },
  },
  allowedSchemes: ['http', 'https'],
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow', target: '_blank' }),
  },
};
// transformTags가 붙이는 속성도 통과시킨다.
(OPTIONS.allowedAttributes as Record<string, string[]>).a = ['href', 'rel', 'target'];

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };

export interface PostBody {
  /** 저장할 정리된 HTML */
  html: string;
  /** 태그를 뺀 글자(길이 검사와 목록 미리보기용) */
  text: string;
}

export function preparePostBody(raw: string): PostBody {
  const html = sanitizeHtml(raw, OPTIONS).trim();
  const spaced = html.replace(/<\/(p|h2|h3|li|tr|blockquote)>|<br\s*\/?>/g, ' ');
  const stripped = sanitizeHtml(spaced, { allowedTags: [], allowedAttributes: {} });
  const text = stripped.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m).replace(/\s+/g, ' ').trim();
  return { html, text };
}
