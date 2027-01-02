// r68 T005 (FR-002, FR-008, FR-009, research R2): what every command is. Its skill in Claude Code, its kind, one sentence, and for what is for the person what it costs, sends or deletes. A test holds this list to `places.ts`, and so to the commands that exist.
// The kind is read from what a command does and not from its name. Where it is not certain, it is for the person: that costs one look, the other way round costs a decision that nobody made.
export const SKILLS = ["now", "gate", "roadmap", "concepts", "knowledge", "research", "spike", "explore", "team", "health", "setup"] as const;
export type Skill = (typeof SKILLS)[number];
/** It reads. It writes something of the person's own that can be taken back. It is for the person. It needs a terminal of its own. */
export type Kind = "reads" | "own" | "person" | "terminal";
export interface What { kind: Kind; /** What it does, or would do. `{1}` is its first word, `{--to}` an option; what is not there is left out with the words in the same brackets `[ ]`. */ does: string; costs?: string; sends?: string; deletes?: string }
export interface Command extends What {
  skill: Skill;
  /** The options that do not change what it is, beside those that every command may have. With any other one it is for the person. */ with?: string;
  /** With this word or option it is something else. */ when?: Record<string, What>;
  /** Without a word or an option that says which one, it is this: a list of what there is. */ bare?: What;
  /** The options that name a file. Its content is kept with a prepared step. */ files?: string;
  /** It reads what is piped into it. */ piped?: true;
}
const reads = (does: string): What => ({ kind: "reads", does }), own = (does: string): What => ({ kind: "own", does }), yours = (does: string, more: Pick<What, "costs" | "sends" | "deletes"> = {}): What => ({ kind: "person", does, ...more }), alone = (does: string): What => ({ kind: "terminal", does });
type Row = What & Omit<Command, "skill" | keyof What>;
const of = (skill: Skill, rows: Record<string, Row>): Record<string, Command> => Object.fromEntries(Object.entries(rows).map(([name, r]) => [name, { skill, ...r }]));
/** Shown where KILN cannot name an amount before it runs. The most that it can be is asked of the command's own page where there is one (`prepared-words.ts`). */
const MODEL = "a model is asked. If it is not one of this machine, that costs money", WORDS = "what the model reads for it, if the model is not on this machine", TEAM = "the team space, to everybody in it";
const model = { costs: MODEL, sends: WORDS }, toTeam = { sends: TEAM };

export const COMMANDS: Record<string, Command> = {
  ...of("now", {
    now: reads("where each feature is, whose turn it is, and since when"), needs: { ...reads("what waits for you, in the order to look at it"), with: "all order" }, status: reads("how the factory is"),
    factories: { ...reads("what each factory builds, and where features meet"), with: "meetings", when: { "--no-warning": yours("{--no-warning} needs no warning in this project any more") } },
    watch: { ...reads("what a step does now, and what it did"), with: "step lines all once" }, "watch say": yours("tells the step that works: {1}"), "watch stop": yours("stops the step that works. What is finished stays, and the feature stands still until you say how it goes on", { costs: "a reply that is under way may still be paid for" }),
    "watch keep": { ...yours("KILN keeps the text of steps for {1} days", { deletes: "the text of steps that is older than that" }), bare: reads("how long KILN keeps the text of steps") },
    "here needs": reads("what waits for you in the factory of this folder"), "here status": reads("what the features of this folder's factory do now"), "here known": reads("the module of a file, and its page"),
    "here gate": own("opens the open gate of this branch in the browser"), "here ask": own("opens a question about a place in the code in the browser"),
    "notify set": yours("changes which notices you get"),
    confirm: { ...yours("carries out a step that was prepared"), when: { "--list": reads("the prepared steps that wait for you") } },
  }),
  ...of("gate", {
    "gate read": { ...reads("the document that waits for you, by its parts"), with: "all changes file" }, "gate brief": reads("the whole brief of a gate"), "gate state": reads("the state of a gate"), "gate built": reads("what was built: requirements, commits, files, and what KILN ran"),
    "gate commands": { ...reads("what KILN runs after each task, and what came of it"), when: { "--allow": yours("KILN may run in this project: {--allow}"), "--packages": yours("KILN may fetch packages with: {--packages}") } },
    "gate comment": { ...own("keeps a comment on {1} until you decide"), with: "file" }, "gate answer": { ...own("keeps an answer to {1} until you decide"), with: "file" }, "gate change": { ...own("keeps your own words for {1} until you decide"), with: "file with undo", files: "with" },
    "gate approve": yours("approves the gate that waits. The factory goes on"), "gate revise": yours("sends the document back to its writer, with what you wrote"), "gate reject": yours("rejects it. The work goes back to {--target}"),
    "gate look-again": yours("the judge reads the document again", model), "gate clarify": { ...yours("KILN looks for what is unclear in the specification, and asks you", model) },
    "gate wait": { ...yours("this gate waits for the feature {--for}"), when: { "--end": yours("this gate does not wait any longer") } }, "gate try-together": yours("tries this feature together with others again: the project's commands run on this machine"),
    "gate move": { ...yours("decides {--gate}: {--kind}"), files: "admit" }, "gate open": { ...yours("opens a gate, for a script"), files: "brief" }, "gate evidence": yours("asks a model for more evidence at {--gate}", model), "gate opinion": yours("asks a model for its opinion at {--gate}", model),
    "gate delegate": { ...yours("lets KILN decide later gates of {--feature} by itself"), when: { disarm: yours("KILN decides no gate of {--feature} by itself any more") } },
    "unit steer": yours("tells the worker of {--unit}: {--text}"), "unit decide-risky": yours("decides whether a worker may do something risky"),
    "feature state": reads("the state of a feature"), "feature journey": reads("where the time of a feature went, gate by gate"), "feature trace": { ...reads("the steps, requests and tools of a feature, in the order of time"), with: "step" },
    "feature admit": yours("takes a feature into the factory"), "feature next": yours("the factory begins its next feature"), "feature go-on": { ...yours("a feature that stands still goes on"), when: { end: yours("ends the feature that stands still"), self: yours("you go on yourself with the feature that stands still") } },
    "feature limit": yours("changes what the feature {--feature} may cost"), "feature move": yours("moves the feature {--feature} to another gate. What was decided after it is decided again"),
    "feature publish": yours("pushes the branch and opens the pull request again", { sends: "the branch of the feature, to the place where the project is kept" }), "feature merge": yours("merges the feature into the main branch of the project", { sends: "the merge, to the place where the project is kept" }),
  }),
  ...of("roadmap", {
    "roadmap rows": reads("the planned features, in their order"), "roadmap proposals": { ...reads("changes to the roadmap that wait for you"), with: "all" }, "roadmap evidence": reads("what speaks for each planned feature, and what against one"), "roadmap version": reads("earlier versions of the roadmap, and what changed between two"),
    "roadmap brief": { ...yours("replaces what the roadmap is planned for"), piped: true, when: { show: reads("what the roadmap is planned for") } }, "roadmap row": yours("changes the roadmap: {1} {2}"), "roadmap shape": yours("the planner makes a new draft of the roadmap", model), "roadmap alternative": yours("the planner makes an alternative: {1}", model),
    "roadmap ask": { ...reads("answers from the record why the roadmap is as it is"), with: "session since event row", when: { "--model": yours("asks the planner's model about the roadmap", model) } }, "roadmap proposal": yours("{1}s the proposal {2}"),
    "roadmap correction": { ...yours("a finding does not count any more"), with: "page because", when: { flag: own("a finding speaks against the planned feature {2}. Nothing changes, and people see it") } },
    "director ask": { ...reads("answers from the record what the director did and why"), with: "since event" }, "director ask-draft": reads("why a draft of the roadmap is as it is"), "director accept": yours("accepts the director's proposal {1}"), "director reject": yours("turns down the director's proposal {1}"),
    "candidate list": { ...reads("ideas that could become features"), with: "all" }, "candidate show": reads("one idea, with what speaks for it"), "candidate propose": { ...own("writes down the idea “{--name}”"), with: "name sentence assumes from yes" }, "candidate evidence": { ...own("adds what speaks for the idea {1}"), with: "page shared says proves yes" },
    "candidate edit": { ...own("changes the idea {1}"), with: "name sentence assumes drop unproven without yes" }, "candidate merge": yours("puts the idea {1} into {--into}"), "candidate close": yours("closes the idea {1}"), "candidate reopen": yours("opens the idea {1} again"),
    "candidate to-roadmap": yours("proposes the idea {1} for the roadmap"), "candidate to-team": yours("proposes the idea {1} to the team", toTeam),
  }),
  ...of("concepts", {
    "concept list": reads("the concepts and how settled each is"), "concept map": reads("how concepts hang together"), "concept show": { ...reads("one concept"), with: "approved version" }, "concept edit": reads("where your draft lies, for your own editor"), "concept check": reads("what is missing or unclear in a draft"),
    "concept diff": { ...reads("what changed in a concept"), with: "with", when: { "--confirm": yours("confirms the differences of {1}") } }, "concept coverage": reads("which requirements have a planned feature"), "concept pinned": reads("which versions of the concepts a feature is built from"), "concept differences": { ...reads("where merged code and a concept say different things"), with: "all" },
    "concept links": { ...reads("links from a concept to research that KILN suggests"), with: "all", when: { "--approve": yours("approves the link {--approve}, in a new version of the concept"), "--turn-down": yours("turns down the link {--turn-down}"), "--bring-back": own("brings back the link {--bring-back}") } },
    "concept start": { ...own("begins a draft of {1}"), with: "from note concept with-brief departs-from experience", files: "from" }, "concept import": { ...own("takes a document in as the draft {--as}"), with: "as" }, "concept correct": { ...own("puts your words in place of one sentence of {1}"), with: "with" }, "concept accept": { ...own("takes suggestions into your draft of {1}"), with: "all" }, "concept take": { ...own("brings findings of a research into your draft of {1}"), with: "section" },
    "concept talk": alone("a talk about a concept"), "concept say": yours("says to KILN about {1}: {2}", model), "concept write-up": yours("KILN writes your ideas on {1} as finished text", model), "concept research": yours("KILN researches for {1}: {2}", model),
    "concept opinion": { ...yours("another model says what it thinks of your draft of {1}", { costs: MODEL, sends: "your whole draft, to that model" }), when: { "--last": reads("what another model said of your draft"), "--take": own("takes a remark of the other model into your draft of {1}") } },
    "concept as-is": { ...yours("KILN writes down what the code is today, as a draft", model), with: "from-space area", when: { "--measured-only": own("writes down what can be measured of the code today, as a draft") } },
    "concept setup": yours("changes which models may work on concepts, and what may leave this machine"), "concept share": yours("puts your draft of {1} where everybody of the factory sees it"), "concept approve": yours("approves the concept {1}"), "concept owner": yours("{--to} answers for the concept {1} from now on"), "concept drop": yours("throws away suggestions, or your draft, of {1}", { deletes: "the suggestions that are named, or the whole draft" }),
    "concept defer": yours("the requirement {1} waits"), "concept adopt": yours("the feature {1} takes newer versions of the concepts from its next step on"), "concept resolve": yours("decides the difference {1}: {2}"), "concept compare": yours("compares the merged feature {1} with the concepts again", model),
    "concept team": { ...yours("changes the concepts that the team has in common", toTeam), when: { list: reads("the concepts that the team has in common") } }, "concept decline": yours("KILN does not offer concepts for this code again"), "concept forget": yours("forgets the talk about {1}", { deletes: "the talk about it" }),
    "brief draft": yours("a model drafts the product brief", model), "brief show": reads("the product brief"), "brief approve": { ...yours("approves the product brief"), files: "file" },
    ...Object.fromEntries([["constitution", "constitution"], ["charter", "experience charter"], ["design-system", "design system"]].flatMap(([k, n]): [string, Row][] => [[`${k} draft`, yours(`a model drafts the ${n}`, model)], [`${k} approve`, { ...yours(`approves the ${n}`), files: "file" }]])),
    "decision propose": yours("a model proposes which choices are open", model), "decision approve-list": { ...yours("approves the list of open choices"), files: "file" }, "decision list": { ...reads("open choices and decisions"), with: "open decided" }, "decision show": reads("one choice or decision, with its reasons"), "decision decide": yours("decides {1}: {--option}"),
  }),
  ...of("knowledge", {
    "wiki search": reads("looks for words in a knowledge base"), "wiki read": reads("a page, with what it is related to"), "wiki questions": reads("your questions, with their answers"),
    "wiki links": { ...reads("links between pages that KILN suggests"), with: "kind", when: { accept: yours("accepts the links {2}"), "turn-down": yours("turns down the links {2}"), "bring-back": yours("brings back the links {2}"), remove: yours("removes the links {2}"), undo: yours("takes back what was decided on link {2}"), look: yours("KILN reads the knowledge base and looks for new links", model), stop: yours("ends the search for links"), "go-on": yours("the search for links goes on", model), leave: yours("gives up the search for links") } },
    "wiki findings": { ...reads("what is wrong in a knowledge base"), with: "links", when: { "--resolve": yours("settles the finding {--resolve}"), "--link": yours("sets the link {--link} right"), "--unlink": yours("takes back the change to the link {--unlink}") } },
    "wiki for-zed": { ...reads("the file that KILN would add so that Zed follows links"), when: { "--yes": own("adds the file so that Zed follows links") } },
    "wiki ingest": yours("the keeper makes pages from {--source}", model), "wiki query": yours("asks the knowledge base: {1}", model), "wiki file": yours("makes the answer {1} a page of the knowledge base"), "wiki stop": yours("ends the question {1}"), "wiki forget": yours("forgets the question {1}", { deletes: "the question with its answer" }),
    "wiki lint": yours("KILN looks through the whole knowledge base for mistakes", model), "wiki revert": yours("takes back what was added with {--ingest}"), "wiki propose": yours("proposes the learning {--learning} for the knowledge base of the workshop"), "wiki maturity": yours("says how far the page {1} can be trusted: {--to}"),
    note: { ...own("writes a note into your notebook"), piped: true }, "note add": { ...own("writes a note into your notebook"), with: "text file code voice item", files: "file", piped: true, when: { "--web": yours("fetches {--web} for your notebook", { sends: "the address, to the place that it names" }) } }, "note list": reads("your notes"), "note show": reads("one note"),
    "note link": { ...own("puts {1} beside a feature or an idea"), with: "candidate off" }, "note clear": yours("says that the note {1} holds no secret"), "note promote": { ...yours("makes the note {1} knowledge of the {--to}"), when: { "--show": reads("what a note would become") } },
    "note suggestions": { ...reads("what KILN noticed about your notes"), when: { "--accept": own("follows the suggestion {--accept}"), "--dismiss": own("puts the suggestion {--dismiss} aside") } }, "note ask": yours("asks your notebook: {1}", model),
    "note settings": { ...reads("the settings of your notebook"), when: Object.fromEntries(["folder", "remote-keeper", "suggestions", "transcriber", "focus"].map((o) => [`--${o}`, yours(`changes a setting of your notebook: ${o} {--${o}}`)])) },
    "feed capture": { ...own("puts something into the Feed"), with: "text file code selected", files: "file", piped: true }, "feed list": { ...reads("what is in the Feed"), with: "waiting unsorted dealt-with" }, "feed item": { ...reads("one thing of the Feed, and where it could go"), with: "id" }, "feed sort": yours("KILN sorts {--id} again", model),
    "feed route": yours("sends {--id} to {--destination}"), "feed unroute": yours("takes back where {--routing} was sent"), "feed share": yours("shares {--id} with the team", toTeam), "feed clear": yours("says that {--id} holds no secret"),
    "feed settings": { ...reads("the settings of the Feed"), when: { "--sorting": yours("the Feed is sorted: {--sorting}"), "--folder": yours("KILN takes in every new file of the folder {--folder}") } },
  }),
  ...of("research", {
    "research list": reads("the researches"), "research status": reads("how far a research is"), "research show": reads("what a research found"), "research read": { ...reads("the page of a research"), with: "part version" }, "research diff": { ...reads("what changed on the page of a research"), with: "from" },
    "research plan": { ...reads("the plan of a research"), when: { "--again": yours("the agent makes another plan: {--again}", model), ...Object.fromEntries(["edit", "note", "path", "web", "no-web"].map((o) => [`--${o}`, yours("changes the plan of the research {1}")])) } },
    "research comment": { ...own("writes a comment on a part of the page"), with: "words take-back" }, "research edit": own("puts your words in place of a part of the page"), "research source": own("says what kind of source {2} is"), "research back-to": own("the page is as it was in version {2}"),
    research: yours("plans a research: {1}", { sends: "nothing yet. The plan shows what would leave" }), "research new": yours("begins a research on “{1}”. The agent asks you what is not clear", model), "research brief": yours("changes what the research {1} is about", model), "research answer": yours("answers the agent of the research {1}: {2}", model),
    "research approve": yours("approves the plan of {1}, and the research begins", { costs: "searches and a model, up to the limit of its length", sends: "the search words to the search service, and what is read to the model" }), "research confirm": yours("confirms the plan of {1}, and the research begins", { costs: "searches and a model", sends: "the search words, and what the plan names" }),
    "research follow-up": yours("asks further in the research {1}: {2}", model), "research revise": yours("the agent revises the parts of {1} that your comments are about", model), "research again": yours("the agent writes once more what {1} means for the factory", model), "research go-on": yours("the research {1} goes on[, up to ${--most}]", model),
    "research stop": yours("stops the research {1}"), "research cancel": yours("gives up the research {1}"), "research complete": yours("completes the research {1}. Its page goes into the knowledge base of the workshop"), "research take-back": yours("takes the page of {1} out of the knowledge base"), "research drop": yours("drops the research {1}", { deletes: "all that it found. It cannot be undone" }),
  }),
  ...of("spike", {
    "spike list": { ...reads("the spikes"), with: "all" }, "spike show": reads("one spike, or one of its commands"), "spike commands": reads("what was run in a spike"), "spike report": reads("the report of a spike, every number looked up again"), "spike branches": reads("branches that spikes left"), "spike measure": { ...own("writes down a measurement: {2}"), with: "unit from" },
    "spike start": yours("begins a spike: {1}. It gets a copy of the project"), "spike ask": yours("an agent works on: {2}", model), "spike steer": yours("tells the agent of {1}: {2}"), "spike run": yours("runs a command in the copy of the spike {1}"), "spike allow": alone("allows the command {1}, after you have read it"), "spike refuse": yours("refuses the command {1}"), "spike clear": yours("says that the output of {1} holds no secret"),
    "spike extend": yours("the spike {1} gets {--minutes} more minutes"), "spike pause": yours("pauses the spike {1}"), "spike resume": yours("the spike {1} goes on"), "spike stop": yours("stops the spike {1}"), "spike conclude": yours("ends the spike {1} with the answer {--answer}. The keeper drafts the report", model), "spike abandon": yours("gives up the spike {1}"),
    "spike hand-on": yours("hands the spike {1} to {--to}", { sends: "its branch, to the repository of the team" }), "spike take": { ...yours("goes on with the spike {1} of a colleague"), bare: reads("the spikes that colleagues handed to you") }, "spike forget": yours("forgets the spike {1}", { deletes: "its folder, its branch and its measurements" }),
  }),
  ...of("explore", {
    "explore list": reads("the spaces in which code is explored"), "explore status": reads("how far a space is read"), "explore map": reads("the modules of the code, or one of them"), "explore entries": reads("what enters the program: requests, jobs, events, commands"), "explore hotspots": reads("where the code changes most and is most tangled"), "explore questions": reads("your questions about the code, with the answers"),
    "explore correct": { ...own("corrects a sentence on the page {1}"), with: "replaces with" }, "explore keep": { ...own("makes the answer {1} a page of the space"), with: "as" }, "explore scan": { ...yours("KILN reads the code and writes its pages", model), with: "background", when: { "--no-model": own("reads the code again, without a model") } },
    "explore open": yours("makes a private copy of {1} to explore", { sends: "a request for the code, if it is kept elsewhere" }), "explore ask": yours("asks about the code: {1}", model), "explore trace": yours("follows {1} through the code", model), "explore tests": yours("runs the tests of the code"),
    "explore model": yours("changes which model reads the code of a space"), "explore forget": yours("forgets the question {1}", { deletes: "the question with its answer" }), "explore remove": yours("removes the space {1}", { deletes: "the copy of the code and what was written about it" }),
    "scan status": reads("how far the scan of the project is"), "scan report": reads("what the scan of the project found"), "scan profile": yours("measures the project anew and writes its profile"), "scan correct": yours("corrects the profile of the project: {1} is {2}"), "scan start": { ...yours("KILN reads the whole project and writes its pages", model), when: { "--estimate-only": yours("says how long a scan would take, and notes it") } },
  }),
  ...of("team", {
    "roster show": reads("who may do what"), "roster grant": yours("{1} gets the role {--role}"), "roster revoke": yours("{1} loses the role {--role}"),
    "team shared": { ...reads("what colleagues shared"), with: "look" }, "team research": { ...yours("tells the team what you look into: {2}", toTeam), when: { list: reads("what colleagues look into") } }, "team claim": { ...yours("{1}s a claim: {2}", toTeam), when: { list: reads("who has claimed which work") } }, "team request": { ...yours("{1}s a request to a colleague", toTeam), when: { list: reads("what colleagues ask of each other") } },
    "team knowledge": { ...yours("publishes the page {--page} to the team", toTeam), when: { check: reads("whether the pages of the team are in order") } }, "team roadmap": { ...yours("signs or proposes a change to the roadmap of the team", toTeam), files: "file", when: { show: reads("what a vote on the team's roadmap would sign") } }, "team rules": { ...yours("signs or proposes a change to the rules of the team", toTeam), files: "file" },
    "team share": yours("shares {1} with the team, signed by you", toTeam), "team publish": yours("sends to the team what you have signed", toTeam), "team subscribe": yours("fetches what is new from the team"), "team init": yours("founds a team space"), "team join": yours("joins the team space {1}", { sends: "your key and your name, to the team space" }),
    "team trust": yours("says that the team space is the right one"), "team members": yours("changes who belongs to the team: {1} {2}", toTeam), "team adopt": yours("takes {1} from the team's roadmap into the factory"), "team hand-over": yours("hands the gate {1} to {--to}", toTeam),
  }),
  ...of("health", {
    health: { ...reads("what is wrong in the workshop"), with: "factory" }, "health bundle": yours("writes what helps to find a mistake in this workshop into a file"), "health ack": yours("you know about {1}. It stays on the list, and quiet"), "health snooze": yours("{1} is quiet for {--for}"),
    insights: { ...reads("what the record says in numbers"), with: "days cases" }, "record show": { ...reads("the record of a feature"), with: "run from to limit type" }, "record at": reads("a factory as it was at a moment"), "record why": reads("what led to an entry of the record"), "record status": { ...reads("how long the record is and whether it is whole"), with: "run" }, "record verify": { ...reads("whether nobody changed the record"), with: "run" },
    "record archive-show": { ...reads("an older part of the record"), with: "segment archive verify kind" }, "record rebuild-log": yours("writes the log of the record anew"),
    "trace export": { ...reads("whether traces are sent to a program on this machine"), when: Object.fromEntries(["to", "off", "again", "yes"].map((o) => [`--${o}`, yours("changes whether traces of a factory are sent to a program on this machine")])) }, "trace keep": { ...reads("how long KILN keeps which step used which tool"), when: { "--days": yours("KILN keeps for {--days} days which step used which tool") } },
    check: { ...reads("whether KILN itself is in order"), with: "dir" }, "check config": { ...reads("whether the settings are in order"), with: "dir", when: { "--apply": yours("the changed settings and agent files count from now on") } }, "check model": yours("tries the model {1}", model),
  }),
  ...of("setup", {
    doctor: { ...reads("what this machine can do"), with: "profile" }, init: alone("sets KILN up"), demo: alone("opens a finished feature of an invented shop, to read"), owner: alone("starts one factory, and runs until it is ended"), "workshop start": alone("starts the workshop with all its factories, and runs until it is ended"), update: { ...yours("fetches the newest KILN from GitHub and changes to it"), when: { "--look": reads("whether there is a newer KILN, and what is new in it"), "--back": yours("goes back to the KILN of before"), "--weekly": yours("KILN asks GitHub once a week for a newer version: {--weekly}") } }, uninstall: yours("removes the program KILN. The settings, factories and knowledge stay", { deletes: "the program with all its versions, and nothing of the person's" }), mcp: { ...reads("answers another agent, by the permission of that agent"), with: "client" },
    "workshop list": reads("the factories of this workshop"), "workshop register": yours("takes the factory {--name} into the workshop"), "workshop retire": yours("takes the factory {--factory-id} out of the workshop. Its files stay"), "factory spec-kit": { ...reads("what setup made and the main branch does not have yet"), when: { "--to-main": yours("puts Spec Kit and the approved constitution on the main branch of this project, as one commit. Nothing is sent to a code host") } }, "factory set-profile": yours("the factory {1} works with the profile {2}: which models it may use, and where they run"), "flow list": { ...reads("which gates a feature passes"), with: "flow" },
    "skeleton init": yours("writes the first feature of a new product"), "skeleton verify": yours("tries the first feature of a new product: commands run on this machine"),
    "agent list": reads("which other agents may ask KILN"), "agent show": reads("what another agent may ask and what it got"), "agent fits": reads("whether the plugin and KILN fit each other"), "agent may-open": reads("whether Claude Code may open these files, or KILN holds one of them back"), "agent allow": yours("{1} may ask about {--about}", { sends: "what it asks for, to the model of that agent" }), "agent change": yours("changes what {1} may ask about: {--about}", { sends: "what it asks for, to the model of that agent" }), "agent end": yours("{1} may not ask any more"), "agent leave": own("does not show {1} any more, which nobody allowed"),
    "editor text": reads("the tasks and keys for Zed"), "editor copy": reads("where your copies of the projects are"), "editor open": { ...own("opens {1} in Zed"), with: "as-of anyway" },
  }),
};
/** Options that say where and in which form, and never what is done. `--in` too: it names the folder or the factory. */
const EVERYWHERE = "store in host-dir config-dir json by vault vault-path gate feature factory factory-id key repo-path path no-json help home";
/** Without a yes nothing is asked, so it never makes a command milder: for what reads or is one's own it changes nothing. */
const RANK: Record<Kind, number> = { reads: 0, own: 1, terminal: 2, person: 3 };
export interface Meant extends What { /** Null: KILN does not know this command here. */ name: string | null; skill: Skill | null; entry: Command | null; /** The words after the name. */ rest: string[] }
const optionOf = (a: string): string | null => (/^--[a-z]/.test(a) ? a.slice(2).split("=")[0]! : null);

/** What these words would do. What the list does not know is for the person. */
export function meantBy(argv: readonly string[], list: Record<string, Command> = COMMANDS): Meant {
  const two = `${argv[0]} ${argv[1]}`, name = argv[1] !== undefined && Object.hasOwn(list, two) ? two : argv[0] !== undefined && Object.hasOwn(list, argv[0]) ? argv[0] : null;
  if (name === null) return { name: null, skill: null, entry: null, rest: argv.slice(1), kind: "person", does: "something that KILN's list of commands does not name" };
  const entry = list[name]!, rest = argv.slice(name.split(" ").length), end = rest.indexOf("--"), looked = end === -1 ? rest : rest.slice(0, end), options = looked.map(optionOf).filter((o): o is string => o !== null);
  let is: What = entry;
  for (const [key, what] of Object.entries(entry.when ?? {})) {
    const milder = RANK[what.kind] < RANK[entry.kind], hit = key.startsWith("--") ? options.includes(key.slice(2)) : milder ? rest[0] === key : looked.includes(key); // what makes it milder counts only where the command itself looks for it
    if (hit && (is === entry || RANK[what.kind] > RANK[is.kind])) is = what;
  }
  const fine = new Set([...EVERYWHERE.split(" "), ...(entry.with ?? "").split(" "), ...Object.keys(entry.when ?? {}).filter((k) => k.startsWith("--")).map((k) => k.slice(2))]), other = options.find((o) => !fine.has(o)) ?? looked.find((a) => /^-[a-z]/i.test(a));
  if ((is.kind === "reads" || is.kind === "own") && other !== undefined) is = { kind: "person", does: `${is.does}, with an option that KILN's list does not name: ${other.replace(/^-*/, "--")}` };
  const m = { ...is, name, skill: entry.skill, entry, rest }; return entry.bare && is === entry && namesNothing(m) ? { ...m, costs: undefined, sends: undefined, deletes: undefined, ...entry.bare } : m;
}
/** Whether the words name nothing where its sentence needs a name, such as `kiln spike pause` alone. An option that says what is meant is enough. */
export function namesNothing(m: Meant): boolean {
  const need = [...m.does.replace(/\[[^\]]*\]/g, "").matchAll(/\{(\d+)\}/g)].map((x) => Number(x[1])); if (need.length === 0) return false;
  const where = new Set([...EVERYWHERE.split(" "), "yes"]); let words = 0;
  for (let i = 0; i < m.rest.length; i++) { const o = optionOf(m.rest[i]!); if (m.rest[i] === "--") return false; if (o === null) { words++; continue; } if (!where.has(o)) return false; if (!m.rest[i]!.includes("=") && !NO_VALUE.has(o) && m.rest[i + 1] !== undefined && !m.rest[i + 1]!.startsWith("--")) i++; }
  return words < Math.min(...need);
}
const NO_VALUE = new Set(["json", "yes", "all", "undo", "wait", "off", "again", "end", "last", "confirm", "edit", "take", "skip", "enough", "local", "look", "remove", "anyway", "with-brief", "no-factory", "write-now", "this-factory-only", "measured-only", "no-model", "outputs", "allow-remote", "background"]);
/** The words and options as a person reads them in `does`. */
export function filled(does: string, rest: readonly string[]): string {
  const words: string[] = [], options = new Map<string, string[]>();
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!; if (a === "--") { words.push(rest.slice(i + 1).join(" ")); break; }
    const o = optionOf(a); if (o === null) { words.push(a); continue; }
    const v = a.includes("=") ? a.slice(a.indexOf("=") + 1) : !NO_VALUE.has(o) && rest[i + 1] !== undefined && !/^--/.test(rest[i + 1]!) ? rest[++i]! : ""; options.set(o, [...(options.get(o) ?? []), v]);
  }
  const at = (k: string): string => (k.startsWith("--") ? (options.get(k.slice(2)) ?? []).filter(Boolean).join(", ") : /^\d+$/.test(k) ? (words[Number(k) - 1] ?? "") : "");
  return does.replace(/\[([^\]]*)\]/g, (_, inner: string) => ([...inner.matchAll(/\{([^}]+)\}/g)].every((m) => at(m[1]!) !== "") ? inner : "")).replace(/\{([^}]+)\}/g, (_, k: string) => at(k) || "…").replace(/(?:: …|\s+…)+$/, "").replace(/\s{2,}/g, " ").trim();
}
