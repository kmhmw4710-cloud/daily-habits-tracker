# needs: pip install playwright. Runs offline in local (no account) mode.
import pathlib, functools, threading, http.server
from playwright.sync_api import sync_playwright
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(pathlib.Path(__file__).parent.parent))
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8765),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch()
    for w in (1280,360):
        pg=b.new_page(viewport={'width':w,'height':800}); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.route('**/*',lambda r:r.continue_() if '127.0.0.1' in r.request.url else r.abort())
        pg.goto('http://127.0.0.1:8765/index.html')
        pg.click('#cards .tick'); assert pg.locator('#cards .habit.on').count()==1
        pg.click('[data-view=habits]'); pg.click('#ad'); pg.fill('#fn','Test'); pg.click('.box .btn.p')
        assert pg.locator('#all .habit').count()==11
        pg.reload(); assert pg.locator('#cards .habit').count()==11
        pg.click('[data-view=stats]'); assert pg.locator('#per tr').count()==12 and pg.locator('#heat i').count()>=106
        pg.evaluate("()=>{const s=JSON.parse(localStorage['habits-v2:guest']);s.conflicts=[{type:'habits',at:1,lost:{...s.habits['1'],name:'MINE'}}];localStorage['habits-v2:guest']=JSON.stringify(s)}")
        pg.reload(); pg.click('#st'); pg.click('[data-mine]'); pg.keyboard.press('Escape'); assert 'MINE' in pg.inner_text('#cards')
        over=[]
        for v in ('dash','habits','stats','settings'):
            pg.click(f'[data-view={v}]'); over.append(pg.evaluate('document.documentElement.scrollWidth-innerWidth'))
        pg.click('#th'); print(w,'overflow',over,'errors',errs); pg.close()
    pg=b.new_page(); pg.route('**/cdn*/**',lambda r:r.abort())
    pg.goto('http://127.0.0.1:8765/'); pg.evaluate('navigator.serviceWorker.ready'); pg.wait_for_timeout(500)
    srv.shutdown(); srv.server_close(); pg.reload()
    print('offline reload, habits:',pg.locator('#cards .habit').count()); b.close()
