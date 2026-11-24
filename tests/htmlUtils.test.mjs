import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from '../js/utils/htmlUtils.js';

describe('htmlUtils.escapeHtml', () => {
  it('escapes HTML tags and attribute quotes', () => {
    const raw = `<img src=x onerror="alert('xss')"> & "test"`;
    assert.equal(
      escapeHtml(raw),
      '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt; &amp; &quot;test&quot;'
    );
  });

  it('handles null, undefined, numbers, and Thai text safely', () => {
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
    assert.equal(escapeHtml(1234), '1234');
    assert.equal(escapeHtml('ผู้เล่น_1'), 'ผู้เล่น_1');
  });
});
