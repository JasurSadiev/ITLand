/** Course outline only. Teacher guides and assessment keys are private. */
export type PythonProject = { number: number; title: string; skills: string; description: string; homework: string; optional: boolean };
export type PythonMilestone = { number: number; title: string; subtitle: string; test: string; projects: PythonProject[] };
export const milestones: PythonMilestone[] = [
  {
    "number": 1,
    "title": "First steps & decisions",
    "subtitle": "Projects 01–05 · Getting comfortable with Python",
    "test": "Output, variables, input, arithmetic, strings and simple decisions.",
    "projects": [
      {
        "number": 1,
        "title": "Hello, Explorer!",
        "skills": "Printing · Text · Basic errors",
        "description": "Print a playful introduction and get comfortable running a first program.",
        "homework": "Personalize the output.",
        "optional": false
      },
      {
        "number": 2,
        "title": "Character Creator",
        "skills": "Variables · Input · Formatted strings",
        "description": "Ask a few questions and introduce a made-up character.",
        "homework": "Add another question.",
        "optional": false
      },
      {
        "number": 3,
        "title": "Mini Calculator",
        "skills": "Numbers · Arithmetic · Numeric input",
        "description": "Create a small calculator that performs a few calculations.",
        "homework": "Add a calculation and try example cases.",
        "optional": false
      },
      {
        "number": 4,
        "title": "Funny Story Maker",
        "skills": "Strings · Joining text · String methods",
        "description": "Turn a collection of answers into a silly story.",
        "homework": "Add another story detail.",
        "optional": false
      },
      {
        "number": 5,
        "title": "Decision Quiz",
        "skills": "Comparisons · If / else",
        "description": "Ask questions and give different responses based on the answers.",
        "homework": "Add a question and test both paths.",
        "optional": false
      }
    ]
  },
  {
    "number": 2,
    "title": "Repetition & lists",
    "subtitle": "Projects 06–10 · Giving programs more possibilities",
    "test": "Decisions, loops, lists and tracing, with earlier concepts as needed.",
    "projects": [
      {
        "number": 6,
        "title": "Choose-your-path Story",
        "skills": "Elif · Conditions · Tracing",
        "description": "Create a story with different paths based on the reader’s choices.",
        "homework": "Add and test another path.",
        "optional": false
      },
      {
        "number": 7,
        "title": "Countdown Challenge",
        "skills": "While loops · Counters",
        "description": "Repeat actions until a countdown or other condition reaches its end.",
        "homework": "Add a counter or stopping rule.",
        "optional": false
      },
      {
        "number": 8,
        "title": "Pattern Maker",
        "skills": "For loops · Range · Patterns",
        "description": "Use repetition to create a pattern with text.",
        "homework": "Create a second pattern.",
        "optional": false
      },
      {
        "number": 9,
        "title": "Number-guessing Game",
        "skills": "Random numbers · Loops · Hints",
        "description": "Make a game that repeats guesses and gives helpful hints.",
        "homework": "Show the number of attempts.",
        "optional": false
      },
      {
        "number": 10,
        "title": "Task-list Manager",
        "skills": "Lists · Adding and removing · Menus",
        "description": "Create a simple menu for adding and displaying tasks.",
        "homework": "Improve the menu and check invalid choices.",
        "optional": false
      }
    ]
  },
  {
    "number": 3,
    "title": "Functions & data",
    "subtitle": "Projects 11–15 · Organizing ideas in code",
    "test": "Functions, lists, dictionaries and debugging, with relevant earlier concepts.",
    "projects": [
      {
        "number": 11,
        "title": "Party Planner",
        "skills": "Lists · Iteration · Counting",
        "description": "Use a list to organize and summarize guests or supplies.",
        "homework": "Add a helpful count.",
        "optional": false
      },
      {
        "number": 12,
        "title": "Creature Profile",
        "skills": "Dictionaries · Keys · Values",
        "description": "Store and display the attributes of an imaginary creature.",
        "homework": "Add an attribute.",
        "optional": false
      },
      {
        "number": 13,
        "title": "Word Collector",
        "skills": "Dictionaries · Iteration · Counting",
        "description": "Count the words that appear in a short piece of text.",
        "homework": "Handle uppercase and lowercase.",
        "optional": false
      },
      {
        "number": 14,
        "title": "Function Calculator",
        "skills": "Functions · Parameters · Return values",
        "description": "Organize small calculations into reusable functions.",
        "homework": "Add and test one function.",
        "optional": false
      },
      {
        "number": 15,
        "title": "Text Pet",
        "skills": "Functions · Dictionaries · Decisions",
        "description": "Build a menu that lets a student care for a virtual character.",
        "homework": "Add an action and test it.",
        "optional": false
      }
    ]
  },
  {
    "number": 4,
    "title": "Creating independently",
    "subtitle": "Projects 16–20 · Putting it all together",
    "test": "Cumulative theory and a separate practical project covering beginner skills.",
    "projects": [
      {
        "number": 16,
        "title": "Random Question Game",
        "skills": "Modules · Random · Lists",
        "description": "Choose questions from a prepared set to make a simple game.",
        "homework": "Add a question.",
        "optional": false
      },
      {
        "number": 17,
        "title": "Points Tracker",
        "skills": "Input validation · Try / except",
        "description": "Record scores and handle expected invalid input.",
        "homework": "Try invalid inputs and describe the results.",
        "optional": false
      },
      {
        "number": 18,
        "title": "Text Analyzer",
        "skills": "Strings · Lists · Dictionaries",
        "description": "Count words and other simple features in a piece of text.",
        "homework": "Add one statistic.",
        "optional": false
      },
      {
        "number": 19,
        "title": "Collection Explorer",
        "skills": "Searching · Sorting · Debugging",
        "description": "Search or sort a small collection of items.",
        "homework": "Improve one feature and explain a fix.",
        "optional": false
      },
      {
        "number": 20,
        "title": "Personal Capstone",
        "skills": "Planning · Functions · Testing",
        "description": "Plan, build and present a teacher-approved text-based project.",
        "homework": "Complete, test and reflect at an agreed pace.",
        "optional": false
      }
    ]
  }
];
export const optionalProjects: PythonProject[] = [
  {
    "number": 21,
    "title": "Codebreaker",
    "skills": "Loops · Conditions · Word puzzles",
    "description": "Create a word puzzle using repetition and decisions.",
    "homework": "Add a playful clue.",
    "optional": true
  },
  {
    "number": 22,
    "title": "Story Generator",
    "skills": "Random · Functions · Lists",
    "description": "Combine random choices to create unexpected stories.",
    "homework": "Add a new story element.",
    "optional": true
  }
];
export const allProjects = [...milestones.flatMap(m=>m.projects),...optionalProjects];
