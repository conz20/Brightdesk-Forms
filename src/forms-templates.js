// Ready-made forms to start from. Every word can be changed afterwards.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskFormsTemplates = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const AGREE = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'];
  const short = (label, more) => ({ type: 'short-text', label, ...more });
  const long = (label, more) => ({ type: 'long-text', label, ...more });
  const choice = (label, options, more) => ({
    type: 'choice',
    label,
    options,
    ...more
  });
  const many = (label, options, more) => ({
    type: 'multi-choice',
    label,
    options,
    ...more
  });
  const stars = (label, more) => ({
    type: 'rating',
    label,
    levels: 5,
    ...more
  });
  const date = (label, more) => ({ type: 'date', label, ...more });
  const part = (label, hint) => ({ type: 'section', label, hint });
  const must = { required: true };

  const TEMPLATES = [
    {
      id: 'customers',
      name: 'Customer feedback',
      about: 'How people liked your shop or service',
      theme: 'ocean',
      description: 'Thank you for visiting us. This takes about two minutes.',
      questions: [
        {
          type: 'nps',
          label: 'How likely are you to recommend us to a friend?',
          required: true
        },
        stars('How was the service?', must),
        many('What did you like?', ['Friendly people', 'Quick service', 'Good prices', 'Wide choice', 'Easy to find']),
        long('What could we do better?')
      ]
    },
    {
      id: 'event',
      name: 'Event registration',
      about: 'Who is coming, and what they need',
      theme: 'sun',
      description: 'Tell us that you are coming, so that we can save you a place.',
      questions: [
        short('Your name', must),
        short('Email or phone', {
          ...must,
          hint: 'Only used if something about the event changes.'
        }),
        choice('Which session would you like?', ['Morning', 'Afternoon', 'Whole day'], must),
        choice('Food', ['No preference', 'Vegetarian', 'Vegan', 'Gluten free']),
        long('Is there anything we should know to make the day easy for you?')
      ]
    },
    {
      id: 'party',
      name: 'Party invitation',
      about: 'A quick yes or no from your guests',
      theme: 'berry',
      description: 'We would love to see you.',
      branching: true,
      questions: [
        short('Your name', must),
        choice('Are you coming?', ['Yes', 'No', 'Maybe'], {
          ...must,
          go: { No: 'end' }
        }),
        choice('How many people are you bringing?', ['Just me', 'One more', 'Two more', 'Three or more']),
        many('What will you bring?', ['Something to eat', 'Something to drink', 'Music', 'A game'])
      ]
    },
    {
      id: 'quiz',
      name: 'Quiz',
      about: 'Questions with points that mark themselves',
      theme: 'grape',
      description: 'Choose the best answer. You see your points at the end.',
      quiz: true,
      minutes: 10,
      questions: [
        choice('Which planet is closest to the Sun?', ['Venus', 'Mercury', 'Mars', 'Earth'], { ...must, points: 1, right: ['Mercury'] }),
        choice('How many sides does a hexagon have?', ['Five', 'Six', 'Seven', 'Eight'], { ...must, points: 1, right: ['Six'] }),
        many('Which of these are mammals?', ['Dolphin', 'Shark', 'Bat', 'Penguin'], { points: 2, right: ['Dolphin', 'Bat'] }),
        short('What is the chemical sign for water?', {
          points: 1,
          right: ['H2O', 'H₂O']
        })
      ]
    },
    {
      id: 'team',
      name: 'Team survey',
      about: 'How people feel at work',
      theme: 'forest',
      description: 'Your honest answers help us to make work better.',
      questions: [
        {
          type: 'likert',
          label: 'How much do you agree?',
          statements: ['I know what is expected of me', 'I have what I need to do my work', 'My ideas are heard', 'I can balance work and home'],
          options: AGREE,
          required: true
        },
        stars('How happy are you at work at the moment?', must),
        {
          type: 'ranking',
          label: 'What matters most to you?',
          options: ['Pay', 'Time off', 'Learning', 'The people', 'Where I work']
        },
        long('What is one thing we should change?')
      ]
    },
    {
      id: 'course',
      name: 'Course evaluation',
      about: 'What people learned, and how it was taught',
      theme: 'lagoon',
      description: 'Tell us about the course.',
      questions: [
        short('Name of the course', must),
        {
          type: 'likert',
          label: 'The course',
          statements: ['It was well organised', 'The speed was right', 'I can use what I learned'],
          options: AGREE,
          required: true
        },
        stars('How was the teaching?', must),
        choice('How difficult was it?', ['Too easy', 'Just right', 'Too difficult']),
        long('What should stay, and what should change?')
      ]
    },
    {
      id: 'order',
      name: 'Order form',
      about: 'What someone wants, and where it goes',
      theme: 'coral',
      description: 'Fill in one form for each order.',
      questions: [
        part('What would you like?', ''),
        short('Item', must),
        choice('Size', ['Small', 'Medium', 'Large'], must),
        short('How many?', must),
        part('Where does it go?', ''),
        short('Name', must),
        long('Address', must),
        date('When do you need it?')
      ]
    },
    {
      id: 'contact',
      name: 'Contact details',
      about: 'Names, addresses and phone numbers',
      theme: 'paper',
      description: '',
      questions: [
        short('First name', must),
        short('Last name', must),
        short('Phone'),
        short('Email'),
        long('Address'),
        choice('How should we get in touch?', ['Phone', 'Email', 'Post'])
      ]
    },
    {
      id: 'safety',
      name: 'Safety check',
      about: 'Go round the building and tick things off',
      theme: 'sun',
      description: 'Walk round and answer each question. Add a photo of anything that needs mending.',
      questions: [
        short('Checked by', must),
        date('Date', must),
        choice('Are the exits clear?', ['Yes', 'No'], must),
        choice('Do the fire extinguishers have a valid date?', ['Yes', 'No', 'Could not check'], must),
        choice('Is the first aid box full?', ['Yes', 'No'], must),
        { type: 'file', label: 'Photos', most: 5, megabytes: 10 },
        long('What has to be done?')
      ]
    },
    {
      id: 'lunch',
      name: 'Vote on lunch',
      about: 'A small vote for a group',
      theme: 'forest',
      description: 'One vote each.',
      questions: [
        choice('Where shall we eat?', ['Pizza', 'Sushi', 'Salad bar', 'Bring our own'], must),
        {
          type: 'ranking',
          label: 'Which days suit you best?',
          options: ['Monday', 'Wednesday', 'Friday']
        }
      ]
    }
  ];

  // Makes a new form from a template with the form service.
  function build(service, id, options = {}) {
    const template = TEMPLATES.find(item => item.id === id);
    if (!template) throw new Error('This template was not found.');
    const { name, description, theme, quiz, branching, minutes, questions } = template;
    const form = questions.reduce(
      (now, question) => service.addQuestion(now, question),
      service.createForm({ title: options.title || name, description }, options)
    );
    return service.updateForm(form, {
      theme: { id: theme },
      ...(quiz ? { quiz } : {}),
      ...(branching ? { branching } : {}),
      ...(minutes ? { minutes } : {})
    });
  }

  return Object.freeze({
    LIST: Object.freeze(
      TEMPLATES.map(({ id, name, about, theme, questions }) => ({
        id,
        name,
        about,
        theme,
        count: questions.filter(question => question.type !== 'section').length
      }))
    ),
    build
  });
});
