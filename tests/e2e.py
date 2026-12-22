"""python3 tests/e2e.py (needs Playwright and Chrome; set CHROME to use another browser). GitHub and Solana are pretend."""
import http.server, json, os, re, subprocess, sys, threading, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.environ.get("SHOTS")
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_port}/"
fx = json.load(open(os.path.join(ROOT, "tests/fixtures.json")))
node = lambda js: subprocess.check_output(["node", "-e", f"const c=require('{ROOT}/core.js');{js}"], text=True).strip()
ME = node("console.log(c.feeAccount(583231))"); FEES = node("console.log(c.PROGRAM.fees)")
MINT = fx["splits"][0]["want"]["mint"]; SPLIT = node(f"console.log(c.splitAccount('{MINT}'))"); PAYEE = fx["splits"][0]["want"]["payees"][0]["address"]
import base64
def split_paying_me():
    raw = bytearray(base64.b64decode(fx["splits"][0]["data"])); raw[80:112] = bytes(json.loads(node(f"console.log(JSON.stringify([...c.fromBase58('{ME}')]))"))); return base64.b64encode(raw).decode()
SPLIT_DATA = split_paying_me(); FEE_DATA = fx["feeAccounts"][0]["data"]
MANY = json.loads(node("console.log(JSON.stringify([...Array(74)].map((_, i) => c.feeAccount(i + 1))))"))
NASTY = "<img src=x onerror=alert(1)>\u202eevil"
state = {"readme": None, "file": None, "refuse": False, "none": False, "many": False, "profile": True, "calls": []}
def solana(route):
    q = json.loads(route.request.post_data); m, p = q["method"], q["params"]; state["calls"].append(m)
    if m == "getMinimumBalanceForRentExemption": r = 790525
    elif m == "getProgramAccounts":
        if state["refuse"]: return route.fulfill(status=403, body="{}")
        if state["many"]: r = [{"pubkey": k} for k in MANY] if p[1]["filters"][1]["memcmp"]["offset"] == 80 else []; return route.fulfill(json={"jsonrpc": "2.0", "id": 1, "result": r}, headers={"access-control-allow-origin": "*"})
        r = [{"pubkey": SPLIT}] if not state["none"] and p[1]["filters"][1]["memcmp"]["offset"] == 80 else []
    else:
        def one(a):
            if a == ME: return {"lamports": 41700790525, "owner": FEES, "data": [FEE_DATA, "base64"]}
            if a == SPLIT or a in MANY: return {"lamports": 1, "owner": FEES, "data": [SPLIT_DATA, "base64"]}
            if a == MINT: return {"lamports": 1, "owner": "T", "data": {"parsed": {"info": {"extensions": [{"extension": "tokenMetadata", "state": {"name": NASTY, "symbol": "BAD"}}]}}} if p[1]["encoding"] == "jsonParsed" else ["AA==", "base64"]}
        r = {"value": [one(a) for a in p[0]]}
    route.fulfill(json={"jsonrpc": "2.0", "id": 1, "result": r}, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
def github(route):
    if "/repos/" in route.request.url:
        return route.fulfill(status=200 if state["profile"] else 404, json={"default_branch": "trunk"}, headers={"access-control-allow-origin": "*"})
    known = re.search(r"/(users/octocat|user/583231)$", route.request.url, re.I)
    route.fulfill(status=200 if known else 404, json={"id": 583231, "login": "octocat", "type": "User"} if known else {}, headers={"access-control-allow-origin": "*"})
def raw(route):
    if route.request.url.endswith("/octocat/octocat/HEAD/README.md") and state["readme"]: return route.fulfill(body=state["readme"], headers={"access-control-allow-origin": "*"})
    ok = state["file"] and route.request.url.endswith("/octocat/octocat/HEAD/COIN.md")
    route.fulfill(status=200 if ok else 404, body=state["file"] if ok else "", headers={"access-control-allow-origin": "*"})
def shot(page, name):
    if SHOTS: page.wait_for_timeout(600); page.screenshot(path=f"{SHOTS}/{name}.png", full_page=name.endswith("full"))
def check(name, ok):
    print("ok  " if ok else "FAIL", name)
    if not ok: check.bad += 1
check.bad = 0
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"))
    ctx = b.new_context(viewport={"width": 1280, "height": 860}, permissions=["clipboard-read", "clipboard-write"])
    page = ctx.new_page(); problems = []
    page.on("console", lambda m: problems.append(m.text) if m.type == "error" and not re.search("40[134]", m.text) else None)
    page.on("pageerror", lambda e: problems.append(str(e))); page.on("dialog", lambda d: (problems.append("dialog"), d.dismiss()))
    for pat, fn in ((re.compile(r"https://(solana-rpc\.publicnode\.com|solana\.leorpc\.com|not-my-coin\.lifeboatlabs\.workers\.dev)/.*"), solana), ("https://api.github.com/**", github), ("https://raw.githubusercontent.com/**", raw)): ctx.route(pat, fn)
    page.goto(URL); shot(page, "home-full")
    check("the page says lookups go through the helper", "our helper" in page.inner_text("#privacy")); check("nothing is asked for until someone looks something up", not state["calls"])
    look = lambda t: (page.fill("#q", t), page.click("#lookup button"), page.wait_for_timeout(50), page.wait_for_selector("#lookup button:not([disabled])"))
    page.click("#lookup button"); check("an empty search says what to type", "octocat" in page.inner_text("#q-error"))
    look("octocat"); t = page.inner_text("#result")
    check("a developer sees the money and the coin", "41.7 SOL waiting" in t and MINT in t and "1 coin sends" in t)
    check("no file is never called silence", "no COIN.md file" in t and "hasn’t said" not in t)
    check("a coin name can't run code or flip text", "<img src=x" in t and "\u202e" not in t and page.locator("#result img").count() == 0)
    check("with no README, it says so", "couldn’t find a README" in t)
    state["readme"] = "# Hi\n\nThere is no coin for this <img src=x onerror=alert(1)> project. Do not buy one on pump.fun."; look("octocat"); check("a developer's README line is shown, as plain words", "There is no coin for this" in page.inner_text("blockquote") and page.locator("#result img").count() == 0); shot(page, "readme-dev")
    look(MINT); t = page.inner_text("#result"); check("a coin shows it too, without changing the answer", "There is no coin for this" in t and "README mentions coins" in t and page.get_attribute("#coin", "data-face") == "blank"); shot(page, "readme-coin")
    state["readme"] = "# Hi\n\nJust a project."; look("octocat"); check("an ordinary README says nothing was found", "found nothing about coins" in page.inner_text("#result")); state["readme"] = None; look("octocat")
    check("the address can be shared", page.url.endswith("?q=octocat")); shot(page, "developer")
    state["many"] = True; look("octocat"); check("a long list starts with 50", "74 coins send fees to this account. Showing 50." in page.inner_text("#result") and page.locator("#result tbody tr").count() == 50); shot(page, "many-full")
    page.click("text=Show the other 24"); page.wait_for_selector("#result tbody tr:nth-child(74)"); check("and the rest can be shown", "Showing" not in page.inner_text("#result caption") and page.locator("#result button:visible", has_text="Show the other").count() == 0); state["many"] = False
    page.click("text=Copy a link to this answer"); check("an answer's link can be copied", page.evaluate("navigator.clipboard.readText()").endswith("?q=octocat"))
    page.click("text=Write your statement >> nth=1"); page.wait_for_timeout(1000); check("the statement fills in their name and main branch", "octocat/octocat/new/trunk?filename=COIN.md" in page.get_attribute("#w-github", "href"))
    h = page.get_attribute("#w-watch-add", "href"); check("alerts can be turned on in one step", page.is_visible("#w-watch-add") and "octocat/octocat/new/trunk?filename=.github%2Fworkflows%2Fcoin-watch.yml" in h and "issues%3A%20write" in h)
    page.click("#w-badge-copy"); badge = page.evaluate("navigator.clipboard.readText()"); check("a README badge is offered and links back", "badges/not-mine.svg" in badge and badge.endswith("?q=octocat)") and page.evaluate("document.getElementById('w-badge-img').naturalWidth") > 100); shot(page, "badge")
    page.click("#w-copy"); copied = page.evaluate("navigator.clipboard.readText()"); check("copying gives a file this page can read", "not-my-coin: 1" in copied)
    state["file"] = copied; look(MINT); t = page.inner_text("#result")
    check("the coin now says it's not theirs", "not theirs" in t and page.get_attribute("#coin", "data-face") == "no"); check("the small coin is drawn at full size", page.locator(".coin.small .coin-face").bounding_box()["width"] > 110); shot(page, "coin-no")
    page.fill("#claim", "octocat/app"); page.click("text=Check the project"); page.wait_for_selector("text=It does send fees"); check("a claimed project can be checked, and shared", page.url.endswith(f"?q={MINT}&for=octocat%2Fapp"))
    page.goto(page.url); page.wait_for_selector("text=It does send fees"); check("a shared project check opens on its own", True)
    page.goto(f"{URL}?q={MINT}&for=nobody-here"); page.wait_for_selector("text=Star it on GitHub"); check("a wrong project in a link still shows the coin", "for=" not in page.url and "not theirs" in page.inner_text("#result"))
    state["file"] = f"not-my-coin: 1\nCoin: {MINT} mine"; look(MINT); check("a developer can say a coin is theirs", page.get_attribute("#coin", "data-face") == "yes" and "good buy" in page.inner_text("#result"))
    state["file"] = None; state["refuse"] = True; look("octocat"); t = page.inner_text("#result")
    check("if the coin search is refused, the amount still shows", "41.7 SOL waiting" in t and "Couldn’t list the coins" in t); state["refuse"] = False
    state["none"] = True; look("octocat"); check("an empty coin search isn't taken as proof there are none", "may be hiding" in page.inner_text("#result")); state["none"] = False
    state["profile"] = False; page.fill("#w-login", "newperson"); page.wait_for_selector("text=Create your profile project")
    check("alerts wait until there's a project to put them in", page.is_hidden("#w-watch"))
    check("without a profile project, it helps make one", page.get_attribute("#w-github", "href") == "https://github.com/new?name=newperson&visibility=public"); shot(page, "no-profile")
    state["profile"] = True; page.click("text=check again"); page.wait_for_selector("text=Add it on GitHub"); check("and carries on once it's there", "newperson/newperson/new/trunk" in page.get_attribute("#w-github", "href"))
    check("people are only asked for a star after an answer", "Star it on GitHub" in page.inner_text("#result"))
    page.evaluate("document.getElementById('servers').open = true"); page.fill("#server", "hello"); page.click("#server-form button"); check("a wrong server address is caught", "isn’t a server address" in page.inner_text("#server-note"))
    ctx.route("https://mainnet.helius-rpc.com/**", lambda r: r.fulfill(status=401, body="{}", headers={"access-control-allow-origin": "*"}))
    KEY = "01234567-89ab-cdef-0123-456789abcdef"; page.fill("#server", KEY); page.click("#server-form button"); page.wait_for_selector("text=Not saved"); check("a server that doesn't work isn't saved, and the key isn't shown", KEY not in page.inner_text("#server-note") and page.evaluate("localStorage.length") == 0)
    ctx.route("https://mainnet.helius-rpc.com/**", solana); page.click("#server-form button"); page.wait_for_selector("text=it’s saved"); check("a bare Helius key works and is saved", page.evaluate("localStorage.getItem('not-my-coin-server')").endswith(KEY)); page.wait_for_selector("#lookup button:not([disabled])")
    page.fill("#server", ""); page.click("#server-form button"); check("clearing the box goes back", page.evaluate("localStorage.length") == 0)
    look("nobody-here"); check("an unknown account says so", "no GitHub account" in page.inner_text("#result"))
    page.check("input[value=known]"); check("a coin's address is needed to say you know about it", page.is_hidden("#w-github"))
    page.fill("#w-mint", MINT); page.wait_for_selector("#w-github:not([hidden])"); check("and then the file is ready", page.is_visible("#w-github") and "known" in page.inner_text("#w-out"))
    OTHER = MANY[0][:-4] + "pump"
    def press(address, html, before=None):
        ctx.route("https://site.test/**", lambda r: r.fulfill(body=html, content_type="text/html", headers={"content-security-policy": "default-src 'none'"})); ctx.route("https://pump.fun/**", lambda r: r.fulfill(body=html, content_type="text/html", headers={"content-security-policy": "default-src 'none'"}))
        t = ctx.new_page(); t.goto(address)
        if before: t.evaluate(before)
        with ctx.expect_page() as n: t.evaluate(node(f"console.log(c.buttonCode('{URL}'))"))
        n.value.wait_for_load_state(); u = n.value.url; txt = n.value.inner_text("#q-error"); n.value.close(); t.close(); return u, txt
    check("the button checks the coin on pump.fun", f"?q={MINT}" in press(f"https://pump.fun/coin/{MINT}?x=1", f"<p>{OTHER}</p>")[0])
    check("the button finds the one coin on another site", f"?q={OTHER}" in press("https://site.test/pair/abc", f"<p>Address</p><a href='https://pump.fun/coin/{OTHER}'>pump</a>")[0])
    check("the button uses a selected address", f"?q={MINT}" in press("https://site.test/list", f"<p id=a>{MINT}</p><p>{OTHER}</p>", "getSelection().selectAllChildren(document.getElementById('a'))")[0])
    u, txt = press("https://site.test/list", f"<p>{OTHER}</p><p>{'2' * 38}pump</p>"); check("with two coins on the page, it asks instead of guessing", "?q=" not in u and "couldn’t tell which coin" in txt)
    page.goto(f"{URL}?title=&text=Look%20https%3A%2F%2Fpump.fun%2Fcoin%2F{MINT}"); page.wait_for_selector("text=Star it on GitHub"); check("a coin shared from a phone is checked", page.url.endswith(f"?q={MINT}"))
    page.goto(URL); page.click("#bookmark"); check("clicking the button here says to drag it", "drag it" in page.inner_text("#bookmark-hint")); page.evaluate("document.getElementById('traders').scrollIntoView()"); shot(page, "traders")
    for ex in ("#example-dev", "#example-coin"):
        page.goto(URL); n = len(state["calls"]); page.click(ex); check(f"{ex} is labelled as made up and asks nothing", "made up" in page.inner_text("#result") and len(state["calls"]) == n); shot(page, ex[1:])
    for w in (320, 390, 768):
        page.set_viewport_size({"width": w, "height": 800}); page.goto(URL); page.click("#example-dev")
        check(f"nothing spills sideways at {w}px", page.evaluate("document.documentElement.scrollWidth <= innerWidth")); shot(page, f"w{w}-full")
    check("no errors on the page", not problems); [print("   ", x) for x in problems]
    b.close()
sys.exit(1 if check.bad else 0)
