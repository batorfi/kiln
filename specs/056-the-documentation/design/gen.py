# Writes the drawings' HTML. They are drawings: the real pages are Markdown.
import html
H='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>%s</title><link rel="stylesheet" href="../../../kiln/packages/web/public/shared.css"><link rel="stylesheet" href="docs.css"></head>\n<body>%s<script src="frame.js"></script></body></html>\n'
def page(f,title,body): open(f+'.html','w').write(H%(title,body))
def art(name,body,x=''): return f'<main class="art" data-page="{name}" {x}>{body}</main>'
def T(x,y,s,c=''): return f'<text x="{x}" y="{y}" class="{c}">{s}</text>'
def B(x,y,w,h,k,a,b=''):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" class="{k}"/>'+T(x+w/2,y+h/2+(5 if not b else -3),a,'c h')+(T(x+w/2,y+h/2+15,b,'c m') if b else '')
def A(x1,y1,x2,y2,c=''):
    return f'<path d="M{x1} {y1}L{x2} {y2}" class="l {c}" marker-end="url(#a)"/>'
DEF='<defs><marker id="a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L8 4L0 8z" class="a"/></marker></defs>'
def svg(w,h,s,t): return f'<svg class="d" viewBox="0 0 {w} {h}" role="img" aria-label="{t}">{DEF}{s}</svg>'
def nxt(a,b): return f'<div class="next"><a href="#"><small>Before</small>{a}</a><a href="#"><small>Next</small>{b}</a></div>'
w=lambda s: f'<a class="word" href="#">{s}</a>'

# 1 home
g=['Roadmap','Concept','Architecture','Experience','Specification','Work plan','Implementation','Code review','UI review','Verification','Documentation','Merge']
s='';groups=[('Choose',0,1),('Agree',1,6),('Build and prove',6,10),('Release',10,12)]
for n,a,b in groups:
    x=14+a*88;ww=(b-a)*88-8
    s+=f'<rect x="{x}" y="10" width="{ww}" height="122" rx="10" class="kiln" style="opacity:.55"/>'+T(x+ww/2,32,n,'c h')
s+='<path d="M20 74H1064" class="l"/>'
for i,n in enumerate(g):
    x=54+i*88; s+=f'<circle cx="{x}" cy="74" r="11" class="you"/><path d="M{x-4} 74l3 4l6-8" class="l" style="stroke:var(--color-status-wait-fg);stroke-width:2"/>'+T(x,108,n,'c m').replace('<text','<text style="font-size:11.5px"')
strip=svg(1080,140,s,'A feature passes twelve gates in four groups')
parts=[('Understand','What it is, and why it exists'),('Get started','Install, set up, your first feature'),('The key concepts','Gates, agents, judges, the record'),('How the pipeline works','Between two decisions'),('Build a product with KILN','New, existing and legacy codebases'),('The example','A booking service for a tea shop'),('Use KILN every day','The browser and the terminal'),('Knowledge bases','What your factory knows, and how to keep it true'),('Work in your editor','Zed in full, and others'),('Connect other services','GitHub, OpenRouter, Parallel'),('Work as a team','Share out work, review across people'),('The architecture','How it is built, and why so'),('Look it up','Commands, gates, agents, terms')]
home=f'''<main class="home" data-page="home"><h1>A software factory you own</h1><p class="lead">Agents research, design, write and verify. Independent judges check the work. At every gate the work stops until you decide.</p>
<div class="ways"><a href="#"><strong>What is this?</strong><span>The idea, why it may be worth the effort, and when it is not. No command needed.</span><em>20 minutes →</em></a><a href="#"><strong>I want to use it</strong><span>Install KILN, set up your project, and decide your first gate. Then the concepts, one by one.</span><em>Under an hour →</em></a><a href="#"><strong>How is it built?</strong><span>The pipeline, the durable store, the record, the models, and the choices that were not taken.</span><em>For engineers →</em></a></div>
<figure class="scroll">{strip}<figcaption>A feature passes up to twelve gates. Each tick is a decision of a person. Two gates are left out when the feature changes no screen.</figcaption></figure>
<h2>All parts</h2><div class="parts">{"".join(f'<div><b><a href="#">{a}</a></b><span>{b}</span></div>' for a,b in parts)}</div>
<p class="foot"><a href="#">Give this documentation to your AI assistant</a> · KILN 0.1.1 · For Macs with Apple silicon · Apache License 2.0 · This website sets no cookies and counts nobody.</p></main>'''
page('d1-home','KILN documentation',home)

# 2 concept page with diagram and sources
s=T(10,24,'An assistant','h')+T(10,42,'You ask, it answers','m')
s+=B(170,8,110,44,'you','You ask')+A(280,30,318,30)+B(320,8,130,44,'box','A model writes')+A(450,30,488,30)+B(490,8,210,44,'you','You check every line')
s+=T(10,110,'An agent alone','h')+T(10,128,'You ask once','m')
s+=B(170,94,110,44,'you','You ask')+A(280,116,318,116)+B(320,94,190,44,'box','It plans, writes, tests','and judges itself')+A(510,116,548,116)+B(550,94,150,44,'you','You see the end')
s+=T(10,206,'A factory','h')+T(10,224,'You decide on the way','m')
x=170
for a,b in [('Architecture',''),('Code',''),('Proof','')]:
    s+=B(x,176,90,38,'box','Agent',)+A(x+45,214,x+45,232)+B(x,234,90,38,'judge','Judge')+A(x+45,272,x+45,290)+B(x,292,90,38,'you','You decide')+T(x+45,168,a,'c m')
    if x<470: s+=f'<path d="M{x+90} 311H{x+135}V195H{x+176}" class="l" marker-end="url(#a)"/>'
    x+=178
s+=f'<rect x="170" y="346" width="530" height="30" rx="8" class="kiln"/>'+T(435,366,'The record: who decided what, when, and on which grounds','c')
fig=svg(712,384,s,'Three ways to work with models')
body=f'''<p class="crumb">Understand</p><h1>What is an AI software factory?</h1><p class="lead">A factory turns an idea into tested software in fixed steps. Agents do the work of each step, judges check the ones that are hard to take back, and a person decides before the next one begins.</p>
<div class="for"><span>For everybody</span><span>6 minutes</span><span>Nothing to read before</span></div>
<p>Most people meet AI in programming as an <b>assistant</b>. You ask for a function and get one. It is quick, and everything it writes is yours to check. The more it writes, the more you have to read.</p>
<p>The next idea is an <b>agent</b> that works alone. You describe a goal and come back to a finished change. That saves your time at the beginning and costs it at the end: the agent made many small decisions, and you learn about them when they are built. It also judged its own work, and a model that checks itself tends to agree with itself.<sup><a href="#">1</a></sup></p>
<p>A <b>factory</b> changes the order. The work is cut into steps, and each step ends in something that you can read: a concept, a specification, a plan, code, a proof. Between two steps stands a {w("gate")}. There the work stops.</p>
<h2>Three ways to work with a model</h2>
<figure class="scroll">{fig}<figcaption>With an assistant you check everything. With an agent alone you see the end. In a factory you decide after each step. At the steps that are hard to take back a {w("judge")} looks first. Three of them are shown.</figcaption></figure>
<p>In a factory the early decisions are cheap. A wrong sentence in a specification is changed in a minute. Found in the finished code, the same mistake sends the work back through several gates.</p>
<h2>What a factory is not</h2><p>It is not faster for small things. To change a colour you need no gates, and an assistant is the better tool. A factory pays when a feature is large enough that you would be sorry to find the misunderstanding at the end.</p>
<div class="note"><p><b>Our opinion.</b> No study of KILN exists yet. What we expect from it follows from the studies named here, and from our own use.</p></div>
<h2>Sources</h2><ol class="sources"><li>[Author, year, title and address of the study. What it showed, and what it did not.]</li></ol>
{nxt("The documentation","Why the agentic lifecycle needs management")}'''
page('d2-concept','What is an AI software factory?',art('What is an AI software factory?',body))

# 3 sequence
L=[('You',60,'you'),('KILN',215,'kiln'),('Writer',370,'box'),('Judge',525,'judge'),('Git',660,'box')]
s=''
for n,x,k in L: s+=f'<path d="M{x} 44V610" class="life"/>'+B(x-46,8,92,34,k,n)
def M(a,b,y,t,dash=''):
    X={n:x for n,x,_ in L}; x1,x2=X[a],X[b]; d=1 if x2>x1 else -1
    return A(x1+4*d,y,x2-4*d,y,dash)+T((x1+x2)/2,y-7,t,'c m')
y=80
for a,b,t,d in [('You','KILN','begin this feature',''),('KILN','Git','a branch of its own',''),('KILN','Writer','write the specification',''),('Writer','KILN','the draft','dash'),('KILN','Git','keep it',''),('KILN','You','it waits for you','dash')]:
    s+=M(a,b,y,t,d); y+=42
s+=f'<rect x="6" y="{y-22}" width="704" height="92" rx="8" fill="none" class="l dash"/>'+T(16,y-5,'as often as you like','m h')
y+=26
s+=M('You','Writer',y,'sent back with your comments','') ; y+=34; s+=M('Writer','You',y,'the next draft','dash'); y+=58
for a,b,t,d in [('You','KILN','approve',''),('KILN','Writer','write the code, task by task',''),('KILN','Judge','is it what was specified?',''),('Judge','KILN','one objection','dash')]:
    s+=M(a,b,y,t,d); y+=42
s+=T(360,y+4,'The objection is repaired, or you accept it and say why.','c m')
fig=svg(716,y+16,s,'One step of a feature, from the order to the objection')
body=f'''<p class="crumb">How the pipeline works</p><h1>One feature from start to merge</h1><p class="lead">You begin a feature with one decision and end it with one. Between them KILN writes, checks and waits. This page follows one feature through all of it.</p>
<div class="for"><span>For engineers</span><span>12 minutes</span><span>Before this: <a href="#">Gates and decisions</a></span></div>
<h2>The rhythm of a step</h2><p>Every step has the same form. KILN gives an {w("agent")} one job and the documents that it may read. The agent writes. Where the step is judged, a second agent reads the result and did not see how it came to be. Then KILN stops.</p>
<figure class="scroll">{fig}<figcaption>A specification is written, sent back once, and approved. Then the code is written and judged. A solid line is an order, a broken line is an answer.</figcaption></figure>
<div class="note"><p><b>Nothing is approved by waiting.</b> A feature can stand at a gate for a month. No clock, restart or missing answer moves it on.</p></div>
<h2>Follow it yourself</h2><p>At any moment you can ask where a feature is, and look at the step that runs:</p>
<pre class="term"><b>kiln now</b>      <i># where each feature is, and whose turn it is</i>
<b>kiln watch</b>    <i># what the running step reads, writes and runs</i></pre>
<h2>What can go differently</h2><table><tr><th>It happens</th><th>KILN does</th><th>You do</th></tr><tr><td>A judge objects</td><td>gives it back to be repaired</td><td>nothing, or accept it with a reason</td></tr><tr><td>The limit of the feature is near</td><td>stops before it is passed</td><td>raise it, or end the feature</td></tr><tr><td>The Mac sleeps</td><td>goes on where it was</td><td>nothing</td></tr></table>
{nxt("The twelve gates","Agree: Roadmap to Work plan")}'''
page('d3-sequence','One feature from start to merge',art('One feature from start to merge',body))

# 4 example
body=f'''<p class="crumb">The example: a tea shop</p><h1>Book a table</h1><p class="lead">The first feature of the booking service passes all twelve gates. Mara reads, asks, changes her mind once, and has a page that takes bookings.</p>
<div class="for"><span>For everybody</span><span>15 minutes</span><span>Before this: <a href="#">The roadmap</a></span></div>
<div class="note inv"><p><b>An invented story.</b> Mara, her shop and all numbers are made up, and nobody built this service. The screens and the commands are those of KILN.</p></div>
<h2>5. Specification: what exactly counts as done?</h2>
<p>The writer hands over two pages with nine requirements. Mara reads them with a cup of tea. At the third she stops:</p>
<blockquote style="margin:0 0 16px;padding-left:16px;border-left:3px solid var(--color-border-strong);color:var(--color-text-secondary)"><b>FR-003</b> A guest MUST be able to book a table up to 30 days ahead, for every day on which the shop is open.</blockquote>
<p>On holidays the shop is closed, and guests call every time to ask. So she leaves a comment and sends the document back:</p>
<pre class="term"><b>kiln gate comment FR-003 "Name the holiday. Guests ask us every time."</b>
<b>kiln gate revise</b></pre>
<p>Four minutes later it waits again. The sentence has changed, and KILN shows her only that.</p>
<figure><img src="gate-crop.png" alt="The Specification gate in KILN with its two rounds"><figcaption>The Specification gate after the second round. On the left the gates that are done. In the middle what Mara wrote, what was changed, and her approval.</figcaption></figure>
<div class="note"><p><b>What this shows.</b> Her comment took one minute. Found in the finished page, the same gap would have gone back through four gates.</p></div>
<h2>6. Work plan: in which pieces?</h2><p>The plan cuts the feature into seven tasks. The first one stores a booking, and nothing can be seen yet. Mara asks why the page does not come first …</p>
{nxt("The roadmap","The page for the staff")}'''
page('d4-example','Book a table',art('Book a table',body))

# 5 reference
body=f'''<p class="crumb">Look it up · The command line</p><h1>kiln gate</h1><p class="lead">Read what waits at a gate, comment on it, and decide.</p>
<div class="for"><span>21 commands</span><span>Made from KILN 0.1.1</span><span>About gates: <a href="#">Gates and decisions</a></span></div>
<p><span class="pill read">reads</span> changes nothing. <span class="pill">keeps</span> writes something of yours that you can take back. <span class="pill you">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.</p>
<h2>kiln gate approve</h2><p><span class="pill you">yours</span> Approves the gate that waits. The factory goes on.</p>
<pre class="term">kiln gate approve [--accept "O2: &lt;why&gt;"] [--looked "SC-004: met"] [--note &lt;text&gt;] [--yes]</pre>
<table><tr><th style="width:215px">Option</th><th>What it does</th></tr><tr><td><code>--accept "O2: &lt;why&gt;"</code></td><td>Accepts an objection of the judge, with your reason. Needed for each one that is still open. The reason stays in the record.</td></tr><tr><td><code>--looked "SC-004: met"</code></td><td>Says what you saw, for a success criterion that only a person can judge.</td></tr><tr><td><code>--note &lt;text&gt;</code></td><td>A note that is kept with the decision.</td></tr><tr><td><code>--yes</code></td><td>Does not ask once more.</td></tr></table>
<h3>Example</h3><pre class="term"><b>kiln gate approve --accept "O2: The old address is used by one shop only."</b></pre>
<div class="note warn"><p><b>At the Merge gate</b> this pushes the branch and opens the pull request.</p></div>
<h2>kiln gate read</h2><p><span class="pill read">reads</span> The document that waits for you, by its parts.</p><pre class="term">kiln gate read [&lt;part&gt;] [--changes]</pre>
<table><tr><th style="width:215px">Option</th><th>What it does</th></tr><tr><td><code>&lt;part&gt;</code></td><td>Shows one part, such as <code>FR-002</code>.</td></tr><tr><td><code>--changes</code></td><td>Shows what changed since the last round.</td></tr></table>
<h2>kiln gate comment</h2><p><span class="pill">keeps</span> Keeps a comment on a part until you decide.</p><pre class="term">kiln gate comment &lt;part&gt; "&lt;text&gt;"</pre>
{nxt("kiln now","kiln roadmap")}'''
page('d5-command','kiln gate',art('The command line',body))

# 6 search
r=[('The key concepts','Gates and decisions','What happens when you <mark>approve</mark>, and why nobody else can do it for you.'),('Look it up · The command line','kiln gate approve','<mark>Approves</mark> the gate that waits. The factory goes on.'),('How the pipeline works','Make the pipeline yours','Let KILN <mark>approve</mark> later gates by itself, for as long as no judge objects.'),('The architecture','From a decision to its effect','What happens inside after you press “<mark>approve</mark>”.'),('Work as a team','Review across people','A colleague reads and <mark>approves</mark> at your gate.')]
body='<p class="crumb">5 of 23 pages with “approve”</p><h1 style="font-size:28px">Search</h1>'+''.join(f'<div style="border:1px solid var(--color-border-default);border-radius:10px;padding:14px 18px;margin:12px 0;{"outline:2px solid var(--color-focus-ring)" if i==0 else ""}"><div class="crumb">{a}</div><a href="#" style="font-weight:650;font-size:17.5px">{b}</a><div style="color:var(--color-text-secondary)">{c}</div></div>' for i,(a,b,c) in enumerate(r))+'<p class="foot">The search works inside your browser. What you type is sent to nobody.</p><style>mark{background:var(--color-status-wait-bg);color:inherit;border-radius:3px;padding:0 2px}</style>'
page('d6-search','Search',art('Search',body,'data-search="approve"'))

# 7 bundle
body=f'''<p class="crumb">Look it up</p><h1>For your AI assistant</h1><p class="lead">All of this documentation as one file, made for assistants that read files. Your assistant then answers from it, and names the page.</p>
<div class="for"><span>For everybody who works with an assistant</span><span>3 minutes</span></div>
<p><a href="#" style="display:inline-block;background:var(--button-primary-bg);color:var(--button-primary-fg);padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Download for KILN 0.1.1</a> &nbsp; <span style="color:var(--color-text-muted);font-size:14.5px">kiln-docs-0.1.1.tgz · its checksum is on the release page</span></p>
<h2>What is in it</h2><p>The same pages as here, as plain Markdown in the <a href="#">Open Knowledge Format</a>. Each page says in its first lines what it is about, for which version it was written, and where it stands on this website.</p>
<pre class="term">kiln-docs/
  index.md             <i># begin here: what is where</i>
  understand/
  concepts/
    gates-and-decisions.md
  reference/
    command-line/gate.md
  …</pre>
<h2>Give it to your assistant</h2><p>Unpack it into your project, for example as <code>docs/kiln-docs</code>. Then tell your assistant once that it is there:</p>
<table><tr><th style="width:170px">Assistant</th><th>Where to write it</th></tr><tr><td>Claude Code</td><td><code>CLAUDE.md</code> in your project</td></tr><tr><td>Codex and others</td><td><code>AGENTS.md</code> in your project</td></tr><tr><td>Cursor</td><td>a rule of the project, or <code>AGENTS.md</code></td></tr></table>
<pre class="term">For questions about KILN, read docs/kiln-docs/index.md first.
Answer from those pages and name the page.</pre>
<h2>What it does not do</h2><p>It only lets your assistant read about KILN. To let Claude Code ask your running KILN, take the <a href="#">plugin</a>. With both, decisions stay yours.</p>
{nxt("Release notes","The documentation")}'''
page('d7-assistant','For your AI assistant',art('For your AI assistant',body))

# 8 words
W=[('Gate','A place where the work stops until a person decides. There are twelve.','Gates and decisions'),('Judge','An agent that checks what another one made. It can object, but it never decides.','Agents and judges'),('Limit','The most that a feature may cost. Before it is reached, KILN stops and asks.','What it costs'),('Objection','What a judge holds against a piece of work. It is repaired, or you accept it and say why.','Objections, repairs and limits'),('Policy','What may leave your machine, and which models may be used.','Models and policy'),('Record','Everything that happened, with the time and the name of who decided. Nobody can change it unnoticed.','The record')]
body='<p class="crumb">Look it up</p><h1>Terms and definitions</h1><p class="lead">Every word that KILN uses in its own way. Other pages lead here where such a word comes first.</p><div class="for"><span>A B C D E F <b>G</b> H I <b>J</b> K <b>L</b> M N <b>O P</b> Q <b>R</b> S T U V W</span></div>'+''.join(f'<h3 style="font:700 20px var(--font-display)">{a}</h3><p>{b}<br><span class="crumb">More: <a href="#">{c}</a></span></p>' for a,b,c in W)
page('d8-words','Terms and definitions',art('Terms and definitions',body))

# 10 knowledge
s=T(90,20,'Sources','c h')+T(360,20,'The knowledge base','c h')+T(630,20,'Who reads it','c h')
for i,(a,b) in enumerate([('Documents','that you add'),('Your code','at one commit'),('Features','that were built'),('Notes','that you hand over')]): s+=B(20,34+i*62,140,48,'box',a,b)+f'<path d="M160 {58+i*62}C200 {58+i*62} 200 150 232 150" class="l" marker-end="url(#a)"/>'
s+='<rect x="236" y="34" width="248" height="234" rx="10" class="kiln" style="opacity:.5"/>'
s+=B(254,50,212,46,'box','The keeper writes','one page for each subject')+A(360,96,360,122)+B(254,124,212,52,'kiln','Pages with their sources','linked with each other')+A(360,204,360,178)+B(254,206,212,48,'judge','Another model checks','and reports findings')
for i,(a,b,k) in enumerate([('You','search, ask, correct','you'),('The planner','before it proposes','box'),('The writers','before they write','box'),('Gates','cite pages','box')]): s+=B(560,34+i*62,140,48,k,a,b)+f'<path d="M484 150C520 150 520 {58+i*62} 556 {58+i*62}" class="l" marker-end="url(#a)"/>'
fig=svg(716,280,s,'Sources become pages, and pages are read')
body=f'''<p class="crumb">Knowledge bases</p><h1>What a knowledge base is</h1><p class="lead">A folder of short pages about your product, each with its sources. KILN writes and links them, you correct them, and every later feature begins with what they say.</p>
<div class="for"><span>For everybody</span><span>7 minutes</span><span>Before this: <a href="#">Workshop, factory, feature</a></span></div>
<h2>Why a factory needs one</h2><p>A model knows nothing about your product. Without help it learns the same things anew for every feature, and forgets them again. People have the same trouble: what was agreed in spring stands in a chat that nobody finds in autumn.</p>
<p>A knowledge base keeps it. When a feature is merged, KILN writes down what was built and why. When you add a document, it reads it and brings the pages up to date. The next feature starts from there.</p>
<figure class="scroll">{fig}<figcaption>On the left what goes in. In the middle a model, the keeper, writes pages, and a second one checks them. On the right who reads them. Nothing in a page decides anything.</figcaption></figure>
<h2>How it differs from what you have</h2><table><tr><th>It is not</th><th>Because</th></tr><tr><td>A folder of documents</td><td>Ten documents about payments become one page about payments, and each sentence still leads to its document.</td></tr><tr><td>A search over your files</td><td>What contradicts itself was noticed when it was written, and not when you ask.</td></tr><tr><td>{w("The record")}</td><td>The record holds what happened and never changes. A page holds what is true now, and changes.</td></tr></table>
<h2>Look into yours</h2><pre class="term"><b>kiln wiki search refund</b>
<b>kiln wiki query "Why do we keep bookings for 90 days?"</b>   <i># asks a model</i></pre>
<div class="note"><p><b>It belongs to you.</b> The pages are plain Markdown in a Git repository. They open in Obsidian or any editor, also without KILN.</p></div>
{nxt("Insights and health","How knowledge comes to be")}'''
page('d10-knowledge','What a knowledge base is',art('What a knowledge base is',body))

# 11 Zed
z='''<div style="background:#1e2227;color:#c8ccd4;border-radius:8px;overflow:hidden;font:12.5px/1.65 var(--font-mono)"><div style="background:#15181c;padding:7px 12px;font:12px var(--font-sans);color:#9aa2ae">tea-shop &nbsp;·&nbsp; src/booking.ts</div><div style="display:grid;grid-template-columns:150px 1fr"><div style="background:#191c21;padding:10px 12px;color:#9aa2ae">src<br>&nbsp;&nbsp;<span style="color:#fff">booking.ts</span><br>&nbsp;&nbsp;hours.ts<br>&nbsp;&nbsp;page.ts<br>specs<br>tests</div><div style="padding:10px 14px;white-space:pre">40  <span style="color:#c678dd">export function</span> <span style="color:#61afef">book</span>(table, day, guests) {
41    <span style="background:#2c4a63">const open = hours(day);</span>
42    <span style="color:#c678dd">if</span> (!open) <span style="color:#c678dd">return</span> closed(day);
43    <span style="color:#c678dd">return</span> store.add({ table, day, guests });
44  }</div></div><div style="border-top:1px solid #333a42;background:#15181c;padding:8px 14px;white-space:pre"><span style="color:#9aa2ae">KILN: what is known about this file</span>
Booking. Used by: page, reminders. Page: Booking a table</div></div>'''
body=f'''<p class="crumb">Work in your editor</p><h1>A day in Zed with KILN</h1><p class="lead">You write and read code in Zed. KILN builds in a copy of its own. With six tasks and a few keys you ask KILN from where you are, and go to the browser only to decide.</p>
<div class="for"><span>For engineers</span><span>10 minutes</span><span>Before this: <a href="#">Set up Zed</a></span></div>
<h2>In the morning: what waits for me?</h2><p>Press <code>alt-n</code>. The list opens at the bottom of Zed. A specification waits. <i>KILN: open gate of this branch</i> brings you to it in the browser. There you read and decide. No task in Zed decides anything.</p>
<h2>While you read code</h2><p>You stand in a file that you do not know. Ask KILN what it knows about it:</p>
<figure>{z}<figcaption>A drawing of Zed. The task <i>KILN: what is known about this file</i> names the module, what uses it, and the page about it.</figcaption></figure>
<table><tr><th>You want to</th><th>Task</th><th>Key</th></tr><tr><td>See what waits for you</td><td>KILN: what waits for me</td><td><code>alt-n</code></td></tr><tr><td>Ask about the line you are on</td><td>KILN: ask about this place</td><td><code>alt-q</code></td></tr><tr><td>Keep the selected lines as a thought</td><td>Feed KILN</td><td><code>alt-k</code></td></tr></table>
<h2>At a code review: from the finding to the line</h2><p>Each finding of a judge has <i>Open in Zed</i>. It opens the factory's copy at that line. If the line has changed since the judge read it, KILN says so first.</p>
<div class="note warn"><p><b>Two copies.</b> The factory builds in its own copy of the repository. Write in yours. What you change in the factory's copy gets in its way.</p></div>
<h2>Ask the agent in Zed</h2><p>If you allow it, Zed's own agent can ask KILN what the knowledge base says and who works on a path. It can only read. …</p>
{nxt("Set up Zed","From a finding to its line, and back")}'''
page('d11-zed','A day in Zed with KILN',art('A day in Zed with KILN',body))

# 9 narrow: the same pages in frames of 390
f=lambda src,h: f'<iframe src="{src}" width="390" height="{h}" style="border:1px solid #7F8985;border-radius:18px;background:#fff"></iframe>'
m=open('d2-concept.html').read().replace('data-page="What is an AI software factory?"','data-page="What is an AI software factory?" data-open="1"'); open('d9-menu.html','w').write(m)
open('d9-narrow.html','w').write('<!doctype html><meta charset="utf-8"><body style="margin:0;padding:24px;background:#EBE7DC;display:flex;gap:22px;width:1720px;box-sizing:border-box">'+''.join(f(x,900) for x in ['d1-home.html','d9-menu.html','d2-concept.html#x','d5-command.html'])+'</body>')
