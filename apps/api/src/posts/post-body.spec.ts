import { describe, expect, it } from 'vitest';
import { preparePostBody } from './post-body.js';

describe('preparePostBody', () => {
  it('허용한 서식은 남긴다', () => {
    const html = '<h2>제목</h2><p style="text-align:center"><strong>굵게</strong> <span style="color:#14284b">색</span></p><table><tbody><tr><td colspan="2">칸</td></tr></tbody></table>';
    expect(preparePostBody(html).html).toBe(html);
  });
  it('스크립트, 이벤트 속성, 위험한 링크와 스타일을 지운다', () => {
    const { html } = preparePostBody('<p onclick="x()" style="background:url(x)">a</p><img src=x onerror=y><a href="javascript:alert(1)">l</a><iframe src="//e"></iframe>');
    expect(html).not.toMatch(/onclick|onerror|javascript|iframe|img|background/);
  });
  it('링크는 새 창과 rel을 붙인다', () => {
    expect(preparePostBody('<a href="https://a.kr">a</a>').html).toContain('rel="noopener noreferrer nofollow"');
  });
  it('텍스트는 태그를 빼고 블록 사이를 띄운다', () => {
    expect(preparePostBody('<p>가 &amp; 나</p><p>다</p>').text).toBe('가 & 나 다');
  });
});
