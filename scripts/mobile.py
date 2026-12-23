"""python scripts/mobile.py http://localhost:5321/ [--live]
Requires Python Playwright and Chromium. Default peer transport is local only.
"""
import re
import sys
import os
from playwright.sync_api import sync_playwright

BASE = sys.argv[1]
# PeerJS transport substitute for offline CI. Real UI, handshake, move protocol
# and rematches run in separate tabs. This does not test ICE or signalling.
PEER = """
class Events {
  map = {};
  on(k,f){ (this.map[k]??=[]).push(f) }
  fire(k,x){ for(const f of this.map[k]??[])f(x) }
}
class Pipe extends Events {
  constructor(peer,id){
    super(); this.peer=peer; this.bus=new BroadcastChannel(id);
    this.bus.onmessage=({data})=>{
      if(data.open){this.ready(); return}
      this.fire("data",data)
    };
  }
  ready(){this.open=true;this.fire("open")}
  send(x){this.bus.postMessage(x)}
  close(){this.bus.close();this.open=false}
}
window.Peer = class extends Events {
  constructor(id=crypto.randomUUID()){
    super(); this.id=id; this.bus=new BroadcastChannel(id);
    this.bus.onmessage=({data})=>{
      const c=new Pipe(data.from,data.id); c.metadata=data.metadata;
      this.fire("connection",c); c.send({open:true}); c.ready()
    };
    setTimeout(()=>this.fire("open",id),10);
  }
  connect(peer,options){
    const id=crypto.randomUUID(), bus=new BroadcastChannel(peer);
    const c=new Pipe(peer,id);
    bus.postMessage({id,from:this.id,metadata:options.metadata}); bus.close(); return c
  }
  destroy(){this.bus.close()}
}
"""

def fit(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.url

def button(page, name):
    return page.get_by_role("button", name=re.compile(name))

def choose(page, turn):
    page.locator(".turn").get_by_text(f"{turn} / 6").wait_for()
    fit(page)
    cards = page.locator(".hand button:enabled")
    assert cards.count() == 4 - (turn-1)//2
    cards.first.tap()
    if turn == 1:
        button(page,"Druck").tap()
    button(page,"Festlegen").tap()

def play(browser,width,height,mode):
    ctx = browser.new_context(viewport=dict(width=width,height=height), is_mobile=True,
                              has_touch=True, reduced_motion="reduce")
    if "--live" not in sys.argv:
        ctx.add_init_script(PEER)
    errors = []
    def visit(url):
        page = ctx.new_page()
        page.set_default_timeout(10000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        return page
    home = visit(BASE)
    pages = [home]
    try:
        button(home,mode).tap()
        fit(home)
        if mode == "Online-Duell":
            button(home,"Raum erstellen").tap()
            code=home.get_by_text(re.compile("^[0-9A-F]{6}$")).first.inner_text()
            guest=visit(BASE+"#"+code)
            pages.append(guest)
            assert guest.get_by_label("Raumcode").input_value() == code
            button(guest,"Beitreten").tap()
        for turn in range(1,7):
            for page in pages:
                choose(page,turn)
            if mode == "Ein Handy":
                button(home,"Gast ist bereit").wait_for()
                assert home.locator(".hand, .turn, [aria-pressed=true].soft").count()==0
                fit(home)
                button(home,"Gast ist bereit").tap()
                choose(home,turn)
            for page in pages:
                advance=button(page,"Abpfiff" if turn==6 else "^Weiter")
                page.locator("button.primary:visible").first.wait_for()
                advance.wait_for()
                fit(page)
                advance.tap()
        for page in pages:
            button(page,"Revanche").wait_for()
            fit(page)
            assert "XP" in page.locator("body").inner_text()
            button(page,"Revanche").tap()
        for page in pages:
            page.locator(".turn").get_by_text("1 / 6").wait_for()
            assert page.locator(".hand button:enabled").count() == 4
        assert not errors, errors
        print("OK", width,height,mode,flush=True)
    except Exception:
        for page in pages:
            print(page.locator("body").inner_text(),errors)
        raise
    finally:
        ctx.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for w,h in [(320,568),(390,844)]:
        for mode in ["Gegen CPU","Ein Handy","Online-Duell"]:
            play(browser,w,h,mode)
    browser.close()
