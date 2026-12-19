// Swagger UI bootstrap for /docs (kept external so the page needs no inline script).
// Cookie sessions work same-origin; state-changing calls echo the CSRF cookie.
window.ui = SwaggerUIBundle({
  url: '/openapi.json',
  dom_id: '#swagger-ui',
  deepLinking: true,
  persistAuthorization: false,
  requestInterceptor: function (req) {
    var m = document.cookie.match(/(?:^|; )mt_csrf=([^;]+)/)
    if (m && req.method && req.method !== 'GET') req.headers['X-CSRF-Token'] = m[1]
    return req
  },
})
