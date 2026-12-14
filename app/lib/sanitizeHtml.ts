import sanitizeHtml from 'sanitize-html'

/**
 * Allow-list sanitiser for blog HTML (the rich-text editor output).
 * Keeps normal formatting, links, images and YouTube/Vimeo embeds; strips scripts,
 * event handlers, javascript: URLs, unknown iframes and inline styles other than colour/alignment.
 */
export function sanitizeBlogHtml(html: unknown): string {
	if (typeof html !== 'string') return ''
	return sanitizeHtml(html, {
		allowedTags: [
			'p', 'br', 'hr', 'div', 'span', 'blockquote', 'pre', 'code',
			'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
			'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'mark', 'small',
			'ul', 'ol', 'li',
			'a', 'img', 'figure', 'figcaption', 'iframe',
			'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
		],
		allowedAttributes: {
			a: ['href', 'name', 'target', 'rel', 'title'],
			img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
			iframe: ['src', 'width', 'height', 'title', 'allowfullscreen', 'frameborder', 'allow'],
			'*': ['class', 'style', 'id'],
			th: ['colspan', 'rowspan'],
			td: ['colspan', 'rowspan'],
		},
		// Editor class names only (ql-align-center, ql-indent-1 …)
		allowedClasses: { '*': ['ql-*'] },
		allowedStyles: {
			'*': {
				color: [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s,.%]+\)$/i],
				'background-color': [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s,.%]+\)$/i],
				'text-align': [/^(left|right|center|justify)$/],
			},
		},
		allowedSchemes: ['http', 'https', 'mailto', 'tel'],
		allowedSchemesByTag: { img: ['http', 'https', 'data'] },
		allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
		transformTags: {
			// External links: safe and no referrer leak
			a: (tagName, attribs) => {
				const href = attribs.href || ''
				const external = /^https?:\/\//i.test(href)
				return {
					tagName,
					attribs: { ...attribs, ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}) },
				}
			},
			h1: () => ({ tagName: 'h2', attribs: {} }),
			img: (tagName, attribs) => ({ tagName, attribs: { loading: 'lazy', ...attribs } }),
		},
	})
}
