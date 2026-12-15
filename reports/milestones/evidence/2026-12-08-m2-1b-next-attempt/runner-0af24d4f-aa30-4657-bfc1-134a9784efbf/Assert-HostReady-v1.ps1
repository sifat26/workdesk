function Assert-WorkDeskHostReady {
    param([ValidateRange(1024,65535)][int]$Port)
    $clock=[Diagnostics.Stopwatch]::StartNew()
    $request=[Net.HttpWebRequest]::Create(('http://127.0.0.1:'+$Port+'/page.html'))
    $request.Method='HEAD';$request.Proxy=$null;$request.AllowAutoRedirect=$false
    $request.Timeout=1000;$request.ReadWriteTimeout=1000;$request.KeepAlive=$false
    $response=$null
    try{
        $response=$request.GetResponse()
        $policy="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; worker-src 'self'; connect-src 'none'; style-src 'self'; img-src 'none'; frame-src 'self'; base-uri 'none'; form-action 'none';"
        if([int]$response.StatusCode -ne 200 -or $response.ContentType -cne 'text/html; charset=utf-8' -or $response.Headers['X-Content-Type-Options'] -cne 'nosniff' -or $response.Headers['Content-Security-Policy'] -cne $policy -or $clock.ElapsedMilliseconds -ge 1000){throw 'Host readiness status/MIME/nosniff/CSP/deadline failed'}
        [pscustomobject]@{status=200;method='HEAD';port=$Port;elapsedMilliseconds=$clock.ElapsedMilliseconds;contract='exact-status-mime-nosniff-csp'}
    }finally{if($response){$response.Close()};$request.Abort()}
}
