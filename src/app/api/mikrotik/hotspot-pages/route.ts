import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// Serves custom MikroTik hotspot login.html that redirects to our billing page
export async function GET(req: NextRequest) {
    const file = req.nextUrl.searchParams.get('file') || 'login';

    if (file === 'login') {
        // This login.html auto-redirects to our billing page
        // MikroTik replaces $(variables) before serving to the user
        const html = `<!DOCTYPE html>
<html>
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>AlphaBN WiFi</title>
<style>
body { margin:0; padding:0; display:flex; align-items:center; justify-content:center; height:100vh; background:#0f172a; font-family:system-ui,sans-serif; }
.loader { text-align:center; color:white; }
.spinner { width:40px; height:40px; border:4px solid rgba(255,255,255,0.2); border-top:4px solid #10b981; border-radius:50%; animation:spin 1s linear infinite; margin:0 auto 16px; }
@keyframes spin { to { transform:rotate(360deg); } }
</style>
<script>
function doRedirect() {
    // Build URL to our billing page with MikroTik variables
    var billing = "https://alphabn-wifi-billing.vercel.app";
    var mac = "$(mac)";
    var ip = "$(ip)";
    var link = "$(link-login-only)";
    var dst = "$(link-orig)";
    var url = billing + "?mac=" + encodeURIComponent(mac) + "&ip=" + encodeURIComponent(ip) + "&link-login=" + encodeURIComponent(link) + "&link-orig=" + encodeURIComponent(dst);
    window.location.href = url;
}
</script>
</head>
<body onload="doRedirect()">
<div class="loader">
    <div class="spinner"></div>
    <p>Redirecting to AlphaBN WiFi...</p>
</div>
</body>
</html>`;
        return new NextResponse(html, {
            headers: { 'Content-Type': 'text/html', 'Content-Disposition': 'attachment; filename="login.html"' }
        });
    }

    if (file === 'alogin') {
        // After-login page — shown after successful authentication
        const html = `<!DOCTYPE html>
<html>
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Connected - AlphaBN WiFi</title>
<style>
body { margin:0; padding:20px; display:flex; align-items:center; justify-content:center; min-height:100vh; background:#0f172a; font-family:system-ui,sans-serif; }
.card { background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:16px; padding:32px; text-align:center; max-width:360px; width:100%; }
h1 { color:#10b981; font-size:24px; margin:0 0 8px; }
p { color:rgba(255,255,255,0.7); font-size:14px; margin:4px 0; }
.info { background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.2); border-radius:12px; padding:16px; margin:16px 0; }
.info p { color:#10b981; font-size:13px; }
.check { font-size:48px; margin-bottom:12px; }
</style>
<script>
setTimeout(function(){ 
    var dst = "$(link-orig)";
    if (dst && dst.indexOf("http") === 0) window.location.href = dst;
    else window.location.href = "https://www.google.com";
}, 3000);
</script>
</head>
<body>
<div class="card">
    <div class="check">✅</div>
    <h1>Connected!</h1>
    <p>Welcome to AlphaBN WiFi</p>
    <div class="info">
        <p>IP: $(ip)</p>
        <p>You are now online</p>
    </div>
    <p style="font-size:12px; opacity:0.5;">Redirecting in 3 seconds...</p>
</div>
</body>
</html>`;
        return new NextResponse(html, {
            headers: { 'Content-Type': 'text/html', 'Content-Disposition': 'attachment; filename="alogin.html"' }
        });
    }

    if (file === 'status') {
        const html = `<!DOCTYPE html>
<html>
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta http-equiv="refresh" content="$(autorefresh)">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Status - AlphaBN WiFi</title>
<style>
body { margin:0; padding:20px; display:flex; align-items:center; justify-content:center; min-height:100vh; background:#0f172a; font-family:system-ui,sans-serif; }
.card { background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:16px; padding:32px; text-align:center; max-width:360px; width:100%; }
h2 { color:white; margin:0 0 16px; }
.row { display:flex; justify-content:space-between; padding:10px 0; border-bottom:1px solid rgba(255,255,255,0.1); }
.label { color:rgba(255,255,255,0.5); font-size:13px; }
.value { color:white; font-size:13px; font-weight:600; }
.btn { display:inline-block; padding:10px 32px; background:linear-gradient(135deg,#ef4444,#dc2626); color:white; border:none; border-radius:10px; font-size:14px; font-weight:600; cursor:pointer; text-decoration:none; margin-top:20px; }
</style>
</head>
<body>
<div class="card">
    <h2>📶 AlphaBN WiFi</h2>
    <div class="row"><span class="label">IP Address</span><span class="value">$(ip)</span></div>
    <div class="row"><span class="label">Connected</span><span class="value">$(uptime)</span></div>
    <div class="row"><span class="label">Time Left</span><span class="value">$(session-time-left)</span></div>
    <div class="row"><span class="label">Downloaded</span><span class="value">$(bytes-in-nice)</span></div>
    <div class="row"><span class="label">Uploaded</span><span class="value">$(bytes-out-nice)</span></div>
    <a href="$(link-logout)" class="btn">Disconnect</a>
</div>
</body>
</html>`;
        return new NextResponse(html, {
            headers: { 'Content-Type': 'text/html', 'Content-Disposition': 'attachment; filename="status.html"' }
        });
    }

    return NextResponse.json({ error: 'Invalid file parameter. Use ?file=login, alogin, or status' }, { status: 400 });
}
