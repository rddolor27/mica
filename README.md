<img src="src/web/logos/mica.svg" alt="" width="96" height="96">

# Mica

Mica is an agent harness with its own engine, and it works with 7 others. An engine is a program that runs AI models on your own computer. You choose which one to use. Mica Engine is built on llama.cpp and does the most by itself. Mica also knows Ollama, LM Studio, llama.cpp, Basalt, Strata, Splash and vLLM, and shows which ones your computer can run. It also connects to Claude, OpenAI, Gemini and DeepSeek in the cloud, and it can work through Claude Code or Codex with the plan you already have. You choose the model for each agent, and you can mix them.

Mica opens as a normal chat with one model. When you want more help, there are two ways:

- **Session:** one agent works for you, as in Claude Code. In a folder, it reads the files, changes them and runs commands, and it asks you first. Or it uses websites for you, in a browser window of its own.
- **Team:** a main agent, the orchestrator, leads a small team, and you are in charge. You say what you want in your own words. The business analyst turns it into requirements, QA checks them, and you approve them. Then the orchestrator makes a plan, the writers write the documents, and QA checks each one. You can add agents of your own, each with its own role, or a ready team with a lead.

You can also turn on an office, a map where you watch the agents work. It is off at first.

The app starts with a fake model. It is free and needs no API key, but it only repeats your sentences. Choose a real model in Settings when you are ready.

## Start

Mica is a Windows program. You need [Node.js](https://nodejs.org) 24 or newer and [Rust](https://rustup.rs).

```
npm start
```

The first start builds the window. It downloads about 300 Rust packages and takes a few minutes. After that, Mica opens in a few seconds. You can also open `desktop\target\release\mica.exe` yourself, or make a shortcut to it. At its first start, Mica also downloads [NOCA](https://github.com/NVIDIA/NOCA) from NVIDIA (82.5 MB), the part that moves a browser. You can already work while it does that.

**Install it as a program:** run `npm run package`, then open `dist/Mica-Setup.exe`. It needs no administrator, and a computer that gets this file needs no Node.js and no Rust. The file has no paid signature, so Windows can warn: choose **More info**, then **Run anyway**. Your work, your settings and your `.env` file are then in `%LOCALAPPDATA%\Mica`. They stay there when you remove Mica in the Windows settings, under **Apps**.

Close the window to stop Mica. If agents are still working, Mica asks first. Their work is saved, and you can continue it after the next start.

**Without the window,** or on another system, run `npm run browser` and open http://localhost:4700. This needs only Node.js. Press Ctrl+C in the terminal to stop it. Keep at most five tabs open: a browser allows only six connections to one address, and each tab uses one.

## The parts of the screen

The bar at the left opens them:

- **Chat:** only you and one model. This is the page you see first.
- **Session:** one agent works in a [folder](#work-in-a-folder) or [on the web](#work-on-the-web).
- **Team:** the main agent and your other agents work on your ideas. Here you also choose who leads.
- **Usage:** how many tokens and how much of your plan you used. See [AI usage](#ai-usage).
- **Settings:** the engines, the models, your own agents, your skills, the limits and the colour. Mica is ice blue. Under **Colour** you can change it to gold, lilac or green.

Each part remembers what you had open. When you turn on the office, you see it in **Session** and **Team**.

## Chat with a model

Mica opens in **Chat**. Choose a model next to **Send**, and ask. The model answers you directly. There is no team, no plan and nothing to approve.

- **Every model that is ready is in the list:** from the cloud, through your plan, or on this computer.
- **Enter sends.** Shift + Enter makes a new line.
- **You see the words while the model writes,** with Claude Code, Ollama and Strata. The other models show the whole answer at once.
- **You can write your next message during an answer,** and send it when the answer is there. **Stop** ends the answer and keeps what was written.
- **Write back to go on.** The model sees what you both said before. In a very long conversation, it sees only the newest part.
- **You can change the model** between two messages. The next one reads the same conversation.
- **It only answers.** It can't open websites or change your files. For that, use a **Session** or the **Team**.
- **Type `/` to use a [skill](#skills).**

Your chats are saved like your ideas. They count for the spending limits and for your plan in the same way.

**The list of chats** has the last one you wrote in on top. The search box looks in the names and in the text. The three dots next to a chat rename it or delete it. A deleted chat is gone for good: its text is removed from the saved file. Its tokens and its cost still count.

**Make this an idea,** at the top right of a chat, hands the chat to your team. The form for a new idea opens with the chat in it. Choose the project, add words or files if you want, and press **Send**. The business analyst reads the whole chat and its files, and writes the requirements for you to approve. What the model said in the chat counts only where you agreed to it. The idea keeps its own copy, also when you delete the chat.

## Skills

A skill says once how you want a kind of work done, such as "Customer letters" or "Meeting notes". After that, every agent can work that way.

**Make one:** open **Settings**, then **Skills**, and press **New skill**. Fill in a name, when it should be used, and how the work is done. Press **Save**. It works from your next message.

**Add a ready-made one:** press **Add a ready-made skill** and choose its folder. Mica copies it. A folder with several skills works too. A ready-made skill is a folder with a `SKILL.md` file, the open format from [agentskills.io](https://agentskills.io) that Claude Code and Codex use too. Read it before you use it: an agent follows what it says.

**Use one:**

- **In a chat or a session,** type `/` or press **Skills**, and pick one. It counts for the whole chat or session.
- **By itself:** in a session and in the team, an agent opens a skill when it fits the task. The conversation shows which one. In the team, the writers and your own agents do this.
- **From a work folder:** a session also finds the skills in `.claude/skills` and `.agents/skills` of its folder. When yours has the same name, yours counts.

**A skill never gives permission.** Agents still ask before they change a file, run a command or open a new website, whatever the skill says. In a folder session, an agent can ask to run a program that came with a skill. Read that command well.

## Connect your apps

Agents can use other apps, such as your calendar, your notes or a database. Mica does this with MCP, the open standard that Claude Code uses too. A setup made for Claude Code works here.

**Connect one:** open **Settings**, then **Apps**. Paste what the website of the app gives you: its address, its setup, or a line that starts with `claude mcp add`. Press **Next**, read what Mica found, and press **Connect**. To try it without an account, paste `https://learn.microsoft.com/api/mcp`. That is the help of Microsoft.

**Use it:** ask for something that needs the app, in a chat or a session. The agent shows you the exact words that it wants to send. You can allow it once, allow this tool for the whole chat or session, or say no with a reason.

**Choose what each tool may do,** under the name of the app:

| Choice | What happens |
|---|---|
| Ask | The agent asks you each time. Every new tool starts here |
| Don't ask | The agent uses it by itself, also in the team. You can't choose this for a tool that says it deletes or overwrites |
| Off | Agents don't know the tool |

- **In the team,** the writers and your own agents use only the tools that you set to "Don't ask".
- **From a work folder:** when a folder has an `.mcp.json` file, the form for a new session tells you. Nothing starts until you press **Connect**, and only sessions in that folder can use the app.
- **Keys go in the `.env` file,** by name. When the setup has a key in it, Mica puts a name in its place and tells you which line to add to `.env`. An app never gets your keys for the model providers.
- **When an app changes a tool,** Mica closes that tool until you have looked at it.

**An app with a sign-in** shows a **Sign in** button. Your own browser opens the page of the app, and you sign in there. Mica never sees your password. Notion (`https://mcp.notion.com/mcp`) and Linear (`https://mcp.linear.app/mcp`) are made for this. Mica keeps the sign-in on this computer, locked with the encryption of Windows, and renews it by itself. **Sign out** deletes it.

**Gmail, Google Calendar and Google Drive** need one more step, because Google wants to know Mica first:

1. Open Google's guide for [Gmail](https://developers.google.com/workspace/gmail/api/guides/configure-mcp-server), [Calendar](https://developers.google.com/workspace/calendar/api/guides/configure-mcp-server) or [Drive](https://developers.google.com/workspace/drive/api/guides/configure-mcp-server). Use the quick setup for personal use, and choose the type **Desktop app**. Google gives you a client ID and a client secret.
2. In Mica, connect the address of the app and name it `gmail`, `calendar` or `drive`: `https://gmailmcp.googleapis.com/mcp/v1`, `https://calendarmcp.googleapis.com/mcp/v1` or `https://drivemcp.googleapis.com/mcp/v1`.
3. Put the client secret in the `.env` file. Its name is the name of the app and `_CLIENT_SECRET`, such as `GMAIL_CLIENT_SECRET`. Then close Mica and open it again.
4. Press **Sign in** and fill in the client ID. Look at the list of rights, and take out what agents must not do. Google's guide names the few that you need. For Gmail, `gmail.readonly` is enough to read.

While your project at Google has the status "Testing", Google ends each sign-in after 7 days. Then you press **Sign in** again.

**Connect only apps that you trust.** An app that runs as a program on your computer can do everything that you can do there. Mica shows you the exact command before the first start.

## Use Mica in a terminal

Keep Mica open, and type these in a terminal in the folder of Mica:

| Command | What it does |
|---|---|
| `.\bin\mica granite` | Loads the model and opens a chat with it |
| `.\bin\mica qwen -engine=ollama` | The same, in the engine you choose |
| `.\bin\mica models` | Shows the models you can use, and which ones are in memory |
| `.\bin\mica start granite` | Loads a model on this computer |
| `.\bin\mica stop granite` | Stops it and gives the memory back |
| `.\bin\mica chat granite` | Chats with a model. Ctrl+C stops an answer, and leaves the chat when nothing is running |
| `.\bin\mica ask granite "Your question"` | Prints one answer and nothing else, so a script can use it |
| `.\bin\mica mcp list` | Shows your apps and how they are |
| `.\bin\mica mcp add` | Connects an app, with the same words as `claude mcp add` |
| `.\bin\mica mcp get notes` | Shows one app and its tools. `mcp remove notes` takes it away |
| `.\bin\mica mcp login notion` | Gives you the address of the sign-in page and waits for you. `mcp logout notion` signs out |

- **Type the name of a model or a part of it.** When it fits more than one, Mica shows them and asks you to choose.
- **Choose the engine with `-engine=`,** such as `mica gemma -engine=basalt`. `-model=basalt` means the same. It also works after `start`, `stop`, `chat`, `ask` and `models`.
- **When the engine isn't there, or doesn't have that model,** Mica says so and shows which models would fit. The terminal never downloads anything. You do that in **Settings**.
- **For Qwen in Basalt,** start Basalt yourself with a Qwen model. When Mica installs Basalt, it comes with Gemma 4 26B.
- **Only models on this computer need `start`.** A chat starts them by itself too. They stop after a few minutes without work.
- **`stop` does not break running work.** It refuses while an agent uses the engine.
- **An engine that you opened yourself,** such as LM Studio, is closed in its own window. In Ollama, Mica can load and unload the model.
- **These chats are normal chats.** You find them in Mica under **Chat**, and they count for the limits and for AI usage.

**To type only `mica` in every folder,** add the folder `bin` to your PATH: open the Start menu, type "environment variables", open **Edit environment variables for your account**, choose **Path**, then **Edit** and **New**, and paste the full path of `bin`. Open a new terminal after that. If you installed Mica with the setup file, it is `%LOCALAPPDATA%\Programs\Mica\bin`.

## Attach files

In a chat and in a new idea for the team, press the paper clip, or drop files anywhere in the window. You can add Word, Excel, PDF and text files, at most ten at once and 20 MB each.

- **The model gets the text, not the pictures.** Click a file under your message to see exactly what the model reads. A scan has no text, so Mica refuses it.
- **The files stay with the chat or the idea.** You don't need to attach them again for the next question.
- **There is a limit of 300,000 characters** for all files of one chat or idea. A model on this computer can read much less at once.
- **In an idea,** the page with the requirements shows which words come from which file.
- **Your file is not changed.** Mica saves only its text, on this computer. With a cloud model, the text goes to that provider with each message.

## The office

The office is off at first, and your team works the same without it. To turn it on, open **Settings**, then **Office**, switch on **Show the office** and save. The map opens at the right side.

- **Each project is a building on the map.** You choose the project when you send an idea, or type a new name.
- **Each idea is a floor** with its own team. The oldest idea is on floor 1.
- **The map shows who needs you.** A sign says "Needs you" or "Had a problem". The lines around a building are bright while agents work there.
- **Click a building to go in.** Click the name of a floor to open that idea, or click an agent to see who it reports to, its model and what it does now. **Back to the map** brings you out again.
- **Look closer or see more.** Use − and + at the top of the office, hold Ctrl and turn the mouse wheel, or press + and −. Close by, you also see the task of each agent. Click the percent, or press 0, to fit the building again.
- **Move around** with the mouse wheel, or hold the left mouse button and drag. A big team gets a big room, so there may be more to the left, to the right and below.
- **The board on the wall is the plan.** Each hexagon is one task: an empty one waits, a blinking one is being worked on or needs you, a dark one is written, a bright one is accepted, and a red one had a problem.
- **The data center is a warehouse on the map.** Every server in it stands for tokens that your agents used, with one row for each model. The servers of today are bright, and the lights of a row blink while that model answers. Click it to go in.
- **Agents without work stand up.** They get coffee, look out of the window, talk or sleep on the sofa. That is only for show. When work comes, they go back to their desk at once, and their label always says what is really happening.
- **Close the map** with the × and open it again with **Office** in the bar at the left. Mica remembers it. You can also make the map larger.
- **Watch in browser** opens the office alone in your browser. There you can only watch. You answer and approve in Mica.

The list on the left shows the same projects, ideas and states in words. Ideas from an older version are in the project "General".

## Use a real model in the cloud

1. Get an API key from one provider:

   | Provider | Before the key works |
   |---|---|
   | [Claude](https://platform.claude.com) | Buy credit first, at least $5. When you make the key, set its **Scope** to one workspace. A key for the whole organization doesn't work in this app |
   | [OpenAI](https://platform.openai.com) | Buy credit when your account has none |
   | [Gemini](https://aistudio.google.com) | You can start for free, but then Google may train on your text. A new key can need a minute. Google may ask you to verify your project first |
   | [DeepSeek](https://platform.deepseek.com) | Add money to your balance. DeepSeek keeps your data in China |

2. Make a file named `.env` in this folder. Write one line for each key you have, with your key after the `=`:

   ```
   ANTHROPIC_API_KEY=
   OPENAI_API_KEY=
   GEMINI_API_KEY=
   DEEPSEEK_API_KEY=
   ```

3. Start the app again. Open **Settings**, then **Cloud models**. The provider now says "Ready".
4. Press **Check**. It sends one very short request, which can cost a tiny amount.
5. Under **Team**, choose the model for the orchestrator, the business analyst, the Writer and QA, then save.

Never share the `.env` file or paste a key into a chat. Git ignores the file, and the app never shows a key on the screen or saves it with your work.

## Use a plan you already have

If you use Claude Code or Codex, your agents can work through it. You need no API key.

1. Install the program and sign in there. **How to set it up** in Settings shows the steps.
2. Open **Settings**, then **Harnesses**. When it says "Ready", press **Check**. This sends one very short message.
3. Under **Team**, choose its models, then save. Each agent of your own can use them too.

- **Claude Code has a choice for each Claude version,** such as Opus 5.6, Opus 5 or Sonnet 5.6. "Automatic" means that Claude Code chooses the version. A few versions need a newer Claude Code: Settings names them. On some plans, Fable uses paid extra credits, and Mica can't count those.
- **Codex shows the models of your own ChatGPT plan,** each with its version, such as GPT-6 Luna or GPT-6.2 Sol. OpenAI decides which plan gets which model. "Codex (recommended)" moves to a newer version by itself. After you change your plan, start Mica again.
- **It counts for the limits of your plan,** not for the spending limits in Mica. Several agents at once use a plan quickly. When the plan is used up, the work pauses and tells you. Press Continue later.
- **The program only answers.** Its own tools, such as changing files or running commands, are off. Your approvals, the plan and QA work the same.
- **Mica never sees your login.** It only asks the program if you are signed in. An account that pays for each use is not accepted, because Mica can't count that money.
- **What your agents send** follows the privacy settings of that account.

## Use a model on this computer

An engine is a program that runs a model on your own computer, for free. Open **Settings**, then **Engines**. The app checks your system and your graphics card, and turns off the engines that can't run here. It has Mica Engine, and it knows Ollama, LM Studio, llama.cpp, Basalt, Strata, Splash and vLLM.

**Mica Engine** is the easiest. Press **Install** once, then choose **Mica Engine (automatic)** for a role under **Team**. It starts by itself when an agent needs it. Each time, it takes the bigger of its two models when at least 6 GB of your graphics memory is free, and the small one when not, for example while you play a game. After 5 minutes without work it stops and gives the memory back. It can install the bigger model only for an NVIDIA card with 8 GB or more. Under **More models** you can add Qwen3.5 4B, Gemma 4 E4B, Ministral 3 8B or gpt-oss 20B, and choose them under **Team**. Settings says which ones fit your graphics card.

For the other engines:

1. Press **Install** next to an engine. One is enough, and you need none if you use a cloud model or a plan. Mica first shows what it will download, how big it is, where it comes from and its licence.
2. **Ollama**, **llama.cpp** and **Basalt** come with a model. Mica starts them when an agent needs them, and stops them after 5 minutes without work. An engine that already runs is left alone. Ollama also has **More models**. **LM Studio** and **Strata** are apps of their own. Mica installs them without a window. Then you open them from the Start menu and get a model there. **How to start it** in Settings shows the steps. The model must be able to read at least 16,384 tokens.
3. Choose the model for each role under **Team**. With Ollama, the list has every downloaded model that can use tools.

Mica downloads an engine only when you say yes, and only on Windows. It checks every file before it opens it, and keeps Mica Engine, Ollama, llama.cpp and Basalt in `data/engines/`. **Delete** in Settings removes them. You remove LM Studio and Strata in the Windows settings, under Apps. Engines that you installed yourself work too. Mica asks only engines on this computer.

## Choose who leads

The lead is the orchestrator: it plans the work and hands it out. Open **Team** and choose its model at the left side, under **Main agent (orchestrator)**. The list has every model that is ready, from Claude, OpenAI, this computer or another provider. Your choice is saved at once and starts with the next task. The other agents keep their models.

## Work in a folder

Open **Session** and keep **In a folder**. Press **Choose folder**, or paste the path of a folder. Choose a model next to **Send**, and say what you want, for example "Make every price 10 percent higher". There are no requirements and no plan. One agent does the work, with the model that you chose here. You can change the model between two messages. The lead of your team stays as it is.

- **It does this alone:** see, read and search the files in that folder: text, Word (`.docx`), Excel (`.xlsx`) and PDF. It can't change Word, Excel and PDF files.
- **It asks you first:** each change of a file and each command. You see the exact lines or the exact command. You can say no and write what to do instead. **Allow all file changes here** stops the questions about files for this piece of work. Commands always ask.
- **It can't do this with its file tools:** leave the folder, or open files that usually hold keys and passwords, such as `.env`.

When it is done, write back to go on. It knows what you both said and did before.

**Undo** next to a file change puts the earlier text back, or removes a new file. It works only while the file is as the agent left it, and not for what a command did.

If the folder has an `AGENTS.md` or `CLAUDE.md`, the agent reads it first. It is information only: it can't allow anything.

Read each command before you allow it. It runs without a sandbox, so it can do everything that you can do on this computer.

## Work on the web

Open **Session**, choose **On the web** and a model, and say what you want, for example "Find out when this shop is open on Sunday". One agent does it in a browser window of its own. It needs Chrome or Microsoft Edge, and NOCA. **Settings**, then **Web**, shows if NOCA is ready.

- **It does this alone:** read the pages of a website that you allowed, scroll, and open its links.
- **It asks you first:** each new website, each button, and all texts of a form before it types them. You see the exact address and the exact words. There is no "always allow" for buttons and forms.
- **It can't do this:** type passwords, codes or card numbers, or open other devices in your home network. When a page needs you, the agent stops and tells you. Do that part in its browser window, then write back.
- **Your own browser stays out of it.** The window has an empty profile, without your tabs, logins and history. It closes 15 minutes after the answer, or at once when you press **Stop**, and Mica deletes everything in it.

The first time, Windows can ask if this program may use your network. Press **Cancel**. Mica needs it only on this computer.

Be careful when you sign in to a website in that window. A plain link on an allowed website opens without a question, and on a badly made website a link can also change or delete something. The agent sees pages as text, not as pictures. Only one agent can use the browser at a time.

## Create your own agents

Press the plus next to **Team**, or open **Settings**, then **Your agents**. Press **New agent** and fill in the form:

- **Name and what it does.** The orchestrator reads this when it decides who gets a task, so say it in one clear sentence.
- **How it should work:** what it must always do, and what it must leave out. You can leave this empty.
- **Where it works:** in every project, or only in one.
- **Web search:** on or off. It works with Claude and OpenAI models, and with Claude Code and Codex.
- **Model:** each agent can have a different one.

Each task of an agent ends in a document, and QA checks it. When a plan uses none of your agents, Mica sends it back once, so that the orchestrator looks again. It can still decide that none of them fits.

When you change or remove an agent, finished work stays as it is. Open work that needs a removed agent pauses and tells you.

## Add a ready team

**Your agents** in Settings also offers three teams: Marketing, Operations and Research. Each has a lead and two agents, and their roles are already written. Press **Add**, choose where the team works, and save. After that you can change every role, add agents to the team and remove them. The lead stays as long as the team does.

Every agent reports to somebody:

- The orchestrator reports to you.
- The business analyst, the Writer, QA, the leads and your agents without a team report to the orchestrator.
- The other agents of a team report to their lead.

When a plan has two or more tasks for one team, its lead gets a task too. The lead waits for the others and makes one document out of theirs, so you can read one result. This is one more document to write and to check, so it uses more tokens. When a team has only one task, its lead stays out.

Each ready team is a file in `roles/ready-teams/`. A change there counts for the teams that you add after it.

## Make a plan

After you approve the requirements, press **Make a plan**. The orchestrator splits the work into tasks: who does each one, what it delivers and which requirements it is for. You approve the plan or say what should change.

## Let the team do the work

Press **Start the work** after you approve the plan. Each task ends in a document. Open the **Documents** tab at the top to read it. **Copy** copies it, and **Save as Word** saves it as a Word file.

- **How many agents work depends on the plan.** Tasks that don't need each other are done at the same time, by up to three writers, three of each agent of your own, and two QA agents. A task that needs an earlier result waits for it. You can change the most for each role with `maxAtOnce` in `roles/team.json`, and for your own agents in `roles/own-agent.json`.
- **A model on this computer does one job at a time,** also when several ideas are open. The other agents wait for it, and that time does not count for their time limit.
- **When a task needs a role that the team doesn't have,** you choose: one of your own agents does it, the Writer does it, you do it yourself, or it is left out.
- **QA checks every document.** After two failed corrections, you decide.
- **You approve all documents at the end.** You can also choose one document and say what should change. Documents that were built on it stay as they are.
- **When one agent has a problem,** the others finish their step and the work pauses. You can try again or leave that task out.

The standard writers can't look things up on the web. What they don't know, they put under "Still open" in the document. An agent of your own can search when you turn that on.

Keep a copy of the `data/` folder before you go back to an older version of the app. An older version can't open an idea whose work has started. It also can't read settings with a team in them, and then uses its standard settings.

## Web search

With a Claude or OpenAI model, or with Claude Code or Codex, the business analyst can look up facts on the web, at most three times for each task. An agent of your own can do it up to five times, when you turn it on. You see each question, the answer and links to the sources. The app sends the question only, never your whole text. A search costs $0.01, plus the text the model reads, and it counts for your spending limits. With Claude Code and Codex it counts for your plan instead. The other models work without web search.

## Speak instead of typing

Speaking works in an up-to-date Chrome, but not in Mica's own window yet. While Mica is open, go to http://localhost:4700 in Chrome and press **Speak**. The first time, Chrome downloads an English speech pack, and then asks to use the microphone. Your words appear in the text box, and nothing is sent until you press Send. Your voice stays on this computer.

## Spending limits

The app stops before it can spend more than $2 on one idea or one chat, or $5 in one day. Work through Claude Code or Codex costs $0 here, because it uses your plan. You can change both limits in Settings. Prices are in the `models.json` file of each provider, such as `src/server/providers/claude/models.json`, with the source and the date they were checked.

## AI usage

Models count text in tokens. One token is about three quarters of a word. Work through a plan or a model on this computer costs $0 here, so tokens show how much it really used.

Press **Usage** at the left to open the page. The line at the bottom shows the tokens of today, and a click on it opens the same page.

- **See how much of your plan is used.** The boxes at the top show each limit of Claude Code and Codex, how much is used and when it starts again. Codex is asked when you open the page, at most once a minute, and this uses no tokens. Claude Code says it only together with an answer, and often without the percent.
- **Choose the time:** today, 7 days, 30 days or all. The boxes and the graph below it follow your choice. Work from before this page existed is counted too, but for Claude Code those older numbers are too low.
- **Choose the models.** Under the time, choose who made the model: Claude, ChatGPT, Gemini, Grok and so on. Then choose one kind of it, such as Opus or Sonnet. The boxes, the graph, the summary and the list then count only those models. A maker is in the row as soon as you used one of its models, through an API key, through a plan or on this computer.
- **Look at the bar graph.** Each bar is split into written, read, and read from cache. **Today** has a bar for each hour, and 7 and 30 days have a bar for each day. **All** goes back to your first answer. When that is more than about three months ago, it has a bar for each month. Point at a bar, or use the arrow keys, to see its numbers.
- **Open a bar.** Click a month to see its days, or a day to see its hours. The boxes, the summary and the list then show only that time. The **×** next to the date brings you back.
- **Everything stays on this computer.** Mica reads the hours from its own log, so your older work has them too. Only chats that you deleted before 27 December 2026 have no hour, and the page says so.
- **Read the summary.** It says in a few sentences who used the most and how it compares with the time before. Mica makes it from the numbers, without a model. **Copy summary** copies it with the lists.
- **See where the tokens went:** by model, by agent, or by idea, session or chat.
- **"Read from cache"** is text that the model already knew from an earlier step. It is much cheaper than new text.
- **Answers that failed or were stopped** have no number, because the provider sends none. The page says how many there were.

The fake model uses no tokens, so with only that model all numbers stay 0. There is no limit on tokens. The spending limits above are in dollars.

## Other settings

Set these in `.env`, or as environment variables, before you start the app.

| Name | What it does | Without it |
|---|---|---|
| `PORT` | The port of the app. The terminal commands need the same one | `4700` |
| `MICA_DATA_DIR` | The folder for saved work | `data` |
| `MICA_NO_DOWNLOADS` | Any text here stops the download of NOCA at the start. You can still press Download in Settings | Mica downloads it once |
| `FAKE_MODEL_SCENARIO` | Makes the fake model fail on purpose. The names are in `src/server/providers/fake/fake.ts` | `normal` |

The agents' instructions are in `roles/`. Restart the app after you change them.

## Where things are

| Folder | Content |
|---|---|
| `roles/` | Who is on the team, their limits and their instructions. `ready-teams/` has the teams that you can add |
| `src/server/` | The event log, the agent loop, the tools and the workflow |
| `src/server/providers/` | One folder for each cloud provider and the fake model: its code, and `models.json` with its models, prices and limits |
| `src/server/engines/` | One folder for each engine on this computer: its code, `engine.json` with what it needs, and `install.json` with what Mica downloads for it. `more-models.json` lists the models that you can add. `limits.json` holds what we ask of them all |
| `src/server/harnesses/` | One folder for each harness that Mica can work through: its code, `harness.json` with its facts, and `models.json` |
| `src/server/folderWork/`, `src/server/webWork/` | The two ways to work with one agent: in a folder, and on the web. `soloWork/` has what both use |
| `src/server/skills/` | Reads, saves and copies the skills, and the tool that opens one |
| `src/server/apps/` | Connects other apps, and the tools that use them. `mcp/` speaks the standard, `signIn/` signs in |
| `src/shared/` | The events, and the view that the server and the screen both build from them |
| `src/web/` | The screen: the conversation, the settings, the office and the microphone |
| `src/terminal/`, `bin/` | The commands for the terminal, and the small file that starts them |
| `desktop/` | The window: a small Rust program made with [Tauri](https://tauri.app). It starts the server and shows its page |
| `desktop/setup/` | The setup program that installs, updates and removes Mica, and the script that packs it into `dist/` |
| `data/` | Your saved work and settings, your skills in `data/skills/`, your apps in `data/apps.json`, your sign-ins to them in `data/app-sign-ins.locked`, the engines that Mica installed, and NOCA. It stays on this computer and out of git |
| `src/web/logos/` | The logos that may be public, from `THIRD_PARTY_NOTICES.md`. You can put more in `data/logos/`, only for this computer: an SVG or PNG file with the id of the engine, harness or provider as its name, such as `claude.svg`, or the name of a model family, such as `qwen.svg`. Then start Mica again |

## Open source

Mica is open source under the [MIT licence](LICENSE), and it is not made to earn money. It uses the work of many other people. Here is all of it, checked on 25 December 2026. The licence texts of the parts inside Mica are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). An installed Mica also has the texts of Node.js, Rust and all Rust packages, in its folder `licences`. All names and logos belong to their owners, who did not make or approve Mica.

**Inside Mica**

| Part | What for | Made by | Licence |
|---|---|---|---|
| [Geist and Geist Mono](https://github.com/vercel/geist-font) | The letters on the screen | The Geist Project Authors, Vercel | OFL 1.1 |
| [Logo of llama.cpp](https://github.com/ggml-org/llama-brand) | Shows which engine is meant | The ggml authors | CC BY-NC 4.0 |
| [Logo of LM Studio](https://lmstudio.ai/brand) | Shows which engine is meant | LM Studio | Their brand rules |
| [Logo of Basalt](https://github.com/jesdga95/basalt) | Shows which engine is meant | Jesús Gulfo | MIT |
| [Logo of Strata](https://github.com/Niko1221/Strata) | Shows which engine is meant | Niko1221 and the Strata contributors | MIT |
| [Logo of Splash](https://github.com/incoai/splash) | Shows which engine is meant | incoai | Apache 2.0 |

**What Mica is built on**

| Part | What for | Made by | Licence |
|---|---|---|---|
| [Node.js](https://github.com/nodejs/node) | Runs the app | Node.js contributors | MIT |
| [SQLite](https://www.sqlite.org/copyright.html) | Saves your work. It comes with Node.js | The SQLite authors | Public domain |
| [Tauri](https://github.com/tauri-apps/tauri) | Makes the window | The Tauri contributors | MIT or Apache 2.0 |
| [Rust](https://github.com/rust-lang/rust) | Builds the window | The Rust contributors | MIT or Apache 2.0 |
| [WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) | Shows the page in the window. It comes with Windows | Microsoft | Not open source |
| [WebView2 loader](https://www.nuget.org/packages/Microsoft.Web.WebView2) | A small part inside the window that finds WebView2 | Microsoft | BSD 3-Clause |

**What Mica downloads by itself at the first start**

| Part | What for | Made by | Licence |
|---|---|---|---|
| [NOCA](https://github.com/NVIDIA/NOCA) | Moves the browser when an agent works on the web. Mica uses its controllers, not its own agent | NVIDIA | Apache 2.0 |
| [Browser Use](https://github.com/browser-use/browser-use) | A part inside NOCA | Browser Use | MIT |

The package of NOCA has more parts of other people. Their names and licences are in its files `THIRD-PARTY.txt` and `third_party`, in `data/tools/noca/program/`.

**What Mica downloads when you press Install**

| Part | What for | Made by | Licence |
|---|---|---|---|
| [llama.cpp](https://github.com/ggml-org/llama.cpp) | Mica Engine and llama.cpp | The ggml authors | MIT |
| [Granite 4.2 3B](https://huggingface.co/ibm-granite/granite-4.2-3b-GGUF) | The small model of Mica Engine, llama.cpp and Ollama | IBM | Apache 2.0 |
| [Granite 4.2 8B](https://huggingface.co/ibm-granite/granite-4.2-8b-GGUF) | The bigger model of Mica Engine, and one to add in Ollama | IBM | Apache 2.0 |
| [Qwen3.5 4B](https://huggingface.co/ggml-org/Qwen3.5-4B-GGUF) | A model to add in Mica Engine and Ollama | Qwen | Apache 2.0 |
| [Qwen3.5 9B](https://ollama.com/library/qwen3.5:9b) | A model to add in Ollama | Qwen | Apache 2.0 |
| [Gemma 4 E4B](https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf) | A model to add in Mica Engine and Ollama | Google | Apache 2.0 |
| [Ministral 3 8B](https://huggingface.co/mistralai/Ministral-3-8B-Instruct-2512-GGUF) | A model to add in Mica Engine | Mistral | Apache 2.0 |
| [gpt-oss 20B](https://huggingface.co/ggml-org/gpt-oss-20b-GGUF) | A model to add in Mica Engine and Ollama | OpenAI | Apache 2.0 |
| [Ollama](https://github.com/ollama/ollama) | An engine | Ollama | MIT |
| [Basalt](https://github.com/jesdga95/basalt) | An engine | Jesús Gulfo | MIT |
| [Gemma 4 26B](https://huggingface.co/jesdga/Gemma-4-Basalt) | The model of Basalt | Google, prepared by Jesús Gulfo | Apache 2.0 |
| [cuBLAS](https://docs.nvidia.com/cuda/eula/index.html) | Basalt needs it | NVIDIA | NVIDIA's own terms, not open source |
| [uv](https://github.com/astral-sh/uv) | Gets Python for Basalt | Astral | MIT or Apache 2.0 |
| [Strata](https://github.com/Niko1221/Strata) | An engine | Niko1221 and the Strata contributors | MIT |
| [LM Studio](https://lmstudio.ai/app-terms) | An engine | LM Studio | Their own terms, not open source |

**What Mica works with, when you have it**

| Part | What for | Made by | Licence |
|---|---|---|---|
| [Claude Code](https://github.com/anthropics/claude-code) | A harness, with your Claude plan | Anthropic | Not open source |
| [Codex](https://github.com/openai/codex) | A harness, with your ChatGPT plan | OpenAI | Apache 2.0 |
| [Chrome](https://www.google.com/chrome/) or [Microsoft Edge](https://www.microsoft.com/edge) | The browser window of the agent on the web | Google, Microsoft | Not open source |
| [Splash](https://github.com/incoai/splash) | An engine for newer Macs | incoai | Apache 2.0 |
| [vLLM](https://github.com/vllm-project/vllm) and [vLLM Metal](https://github.com/vllm-project/vllm-metal) | An engine for Linux and Macs | The vLLM project | Apache 2.0 |

The cloud models of Anthropic, OpenAI, Google and DeepSeek are services with their own terms.

**Where ideas came from.** Their code is not in Mica.

| Project | What Mica learned | Made by | Licence |
|---|---|---|---|
| [T3 Code](https://github.com/pingdotgg/t3code) | One server that owns all the work, and approvals | T3 Tools Inc. | MIT |
| [Paperclip](https://github.com/paperclipai/paperclip) | Agents as a company with roles, tasks and budgets | Paperclip AI | MIT |
| [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents) | An office where you see the agents work | Pablo De Lucca | MIT |
| [OpenCode](https://github.com/anomalyco/opencode) | One harness for many models | opencode | MIT |
| [Basalt](https://github.com/jesdga95/basalt) | The look: small labels and hexagons | Jesús Gulfo | MIT |
| [Obsidian](https://obsidian.md) | The layout with folders, tabs and panes | Obsidian | Not open source |
| [LM Studio](https://lmstudio.ai) | The text box in the middle, and settings with switches | LM Studio | Not open source |

<details>
<summary><b>The 227 Rust packages of the window</b></summary>

Tauri and the window use these packages, or need them while the window is built. Each one is on [crates.io](https://crates.io) under its name, and `desktop/Cargo.lock` has the versions.

- **MIT or Apache 2.0:** anyhow, autocfg, base64, bit-set, bit-vec, bitflags, block-buffer, camino, cargo_toml, cargo-platform, cc, cfg-if, const-oid, cookie, cpufeatures, crc32fast, crossbeam-channel, crossbeam-utils, crypto-common, ctor, deranged, digest, dirs, dirs-sys, displaydoc, dtoa, dyn-clone, equivalent, erased-serde, fastrand, fdeflate, find-msvc-tools, flate2, fnv, form_urlencoded, getrandom (2 versions), glob, hashbrown (2 versions), heck, html5ever, http, hybrid-array, ident_case, idna, idna_adapter, indexmap (2 versions), itoa, json-patch, jsonptr, keyboard-types, libc, lock_api, log, markup5ever, mime, muda, num-conv, parking_lot, parking_lot_core, percent-encoding, pin-project-lite, png, powerfmt, proc-macro2, quote, regex, regex-automata, regex-syntax, rustc_version, rustc-hash, scopeguard, semver, serde, serde_core, serde_derive, serde_derive_internals, serde_json, serde_repr, serde_spanned, serde_with, serde_with_macros, serde-untagged, serialize-to-javascript, serialize-to-javascript-impl, servo_arc, sha2, shlex, siphasher, smallvec, socket2, stable_deref_trait, string_cache, string_cache_codegen, syn (2 versions), tauri, tauri-build, tauri-codegen, tauri-macros, tauri-plugin, tauri-plugin-single-instance, tauri-plugin-window-state, tauri-runtime, tauri-runtime-wry, tauri-utils, tendril, thiserror, thiserror-impl, time, time-core, time-macros, toml, toml_datetime, toml_parser, toml_writer, tray-icon, typeid, typenum, unicode-segmentation, url, utf_types, utf8_iter, uuid, version_check, web_atoms, web-time, window-vibrancy, windows, windows-collections, windows-core, windows-future, windows-implement, windows-interface, windows-link (2 versions), windows-numerics, windows-result, windows-strings, windows-sys (2 versions), windows-threading, windows-version, wry
- **MIT:** bytes, cargo_metadata, cfb, darling, darling_core, darling_macro, derive_more, derive_more-impl, dom_query, embed-resource, ico, infer, mio, new_debug_unreachable, phf, phf_codegen, phf_generator, phf_macros, phf_shared, plist, precomputed-hash, quick-xml, schemars, schemars_derive, simd-adler32, strsim, synstructure, tauri-winres, tokio, tracing, tracing-attributes, tracing-core, urlpattern, vswhom, vswhom-sys, webview2-com, webview2-com-macros, webview2-com-sys, winnow, winreg, zmij
- **Unicode 3.0:** icu_collections, icu_locale_core, icu_normalizer, icu_normalizer_data, icu_properties, icu_properties_data, icu_provider, litemap, potential_utf, tinystr, writeable, yoke, yoke-derive, zerofrom, zerofrom-derive, zerotrie, zerovec, zerovec-derive
- **Unlicense or MIT:** aho-corasick, byteorder, memchr, same-file, walkdir, winapi-util
- **MPL 2.0:** cssparser, cssparser-macros, dtoa-short, option-ext, selectors
- **MIT, Apache 2.0 or Zlib:** miniz_oxide (2 versions), raw-window-handle, static_vcruntime
- **Zlib:** foldhash, zlib-rs
- **0BSD, MIT or Apache 2.0:** adler2
- **Apache 2.0:** tao
- **Apache 2.0 and MIT:** dpi
- **CC0 1.0, MIT-0 or Apache 2.0:** dunce
- **MIT or Apache 2.0, and Unicode 3.0:** unicode-ident

</details>
