/* Estilo común de documentos comerciales públicos, sin datos internos. */
export const STUDIO_DOCUMENT_BRAND="<svg class=\"ev-doc-logo\" aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\"><rect width=\"64\" height=\"64\" rx=\"13\" fill=\"#124a43\"/><path d=\"M10 46h44M15 40l5-16h24l5 16zM21 32h22M28 24l-2 16m10-16 2 16\" fill=\"none\" stroke=\"#9bd4c7\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M35 6 16 32h15l-2 21 22-30H35z\" fill=\"#f5cc62\" stroke=\"#124a43\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/></svg><div><h1>ENERGÍA VITAL</h1><p class=\"ev-doc-sub\">BONAIRE · SOLUCIONES ENERGÉTICAS · bnergiv.com</p></div>";
export const STUDIO_DOCUMENT_CSS=`
@page{size:A4 portrait;margin:15mm 14mm 17mm;@bottom-left{content:"Energía Vital · bnergiv.com";font:8pt Arial;color:#526d75}@bottom-right{content:counter(page) " / " counter(pages);font:8pt Arial;color:#526d75}}
*{box-sizing:border-box}body{font:10.5pt/1.55 system-ui,Arial,sans-serif;color:#18323a;background:#fff}
.ev-doc-header{display:flex;align-items:center;gap:12px;padding:15px 18px;margin:0 0 18px;border:0;border-radius:10px;background:#10343b;color:#fff;break-inside:avoid;break-after:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.ev-doc-header>div{min-width:0;overflow-wrap:anywhere}.ev-doc-header .ev-doc-logo{display:block;flex:0 0 46px;width:46px;height:46px;max-width:46px;max-height:46px}
.ev-doc-header h1{color:#fff;font-size:20px;line-height:1.2;margin:0}.ev-doc-sub{font-size:10px;color:#cce5df;line-height:1.4;margin:4px 0 0;letter-spacing:.045em}
h2,h3{break-after:avoid;overflow-wrap:anywhere}h3{color:#154d48}p,dd,td,th{overflow-wrap:anywhere}
table{width:100%;max-width:100%;border-collapse:collapse}thead{display:table-header-group}tr{break-inside:avoid}th{background:#e4efeb;color:#183d38;print-color-adjust:exact;-webkit-print-color-adjust:exact}th,td{vertical-align:top}
footer{border-top:1px solid #d9e5e4;padding-top:10px;color:#526d75}
@media screen{body{max-width:850px;margin:22px auto;padding:18px}}
@media screen and (max-width:550px){body{margin:0;padding:12px}.ev-doc-header{padding:12px}.ev-doc-header h1{font-size:18px}.meta{grid-template-columns:1fr}td,th{padding:4px!important}}
@media print{body{margin:0;padding:0;max-width:none}.ev-doc-header{border-radius:0;padding:4mm 5mm;margin-bottom:5mm}.ev-doc-header h1{font-size:15pt}.ev-doc-header .ev-doc-logo{width:12mm;height:12mm;flex-basis:12mm;max-width:12mm;max-height:12mm}.ev-doc-sub{font-size:8.5pt}}
`;
