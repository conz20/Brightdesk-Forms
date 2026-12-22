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
      group: 'Business',
      more: 'Find out what customers think of your shop or service, and what would make them come back.',
      inside: ['How likely they are to recommend you, from 0 to 10', 'Stars for the service', 'What they liked, and room for ideas'],
      words: 'satisfaction nps review',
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
      group: 'Events',
      more: 'Let people sign up for a meeting, a class or an open day, and know what to prepare.',
      inside: ['Name and how to reach them', 'Morning, afternoon or the whole day', 'Food and other needs'],
      words: 'sign up conference workshop',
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
      group: 'Events',
      more: 'A quick yes or no from your guests. Who cannot come is done after one question.',
      inside: ['Yes, no or maybe', 'How many people come along', 'What everyone brings'],
      words: 'birthday rsvp guests',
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
      group: 'School',
      more: 'Test what people know. The form marks itself and shows the points at the end.',
      inside: ['Four questions with points and right answers', 'A time limit of 10 minutes', 'Points at the end'],
      words: 'test exam points',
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
      group: 'Work',
      more: 'Ask your team how work is going, and find out what matters most to them.',
      inside: ['Agree or disagree with four statements', 'Stars for how happy people are', 'Put things in order of importance'],
      words: 'employee staff engagement',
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
      group: 'School',
      more: 'Learn what worked in a course or a training day and what to change next time.',
      inside: ['Three statements about the course', 'Stars for the teaching', 'Too easy, just right or too difficult'],
      words: 'training teacher feedback',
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
      group: 'Business',
      more: 'Take orders on paper or on this computer: what, how many and where it goes.',
      inside: ['Item, size and number', 'Name and address', 'The day it is needed'],
      words: 'shop sales request',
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
      group: 'Work',
      more: 'Collect names, addresses and phone numbers in the same way every time.',
      inside: ['First and last name', 'Phone, email and address', 'How people like to be reached'],
      words: 'address details',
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
      group: 'Work',
      more: 'Walk round the building with a checklist and write down what needs mending.',
      inside: ['Exits, extinguishers and the first aid box', 'Space for up to five photos', 'What has to be done'],
      words: 'inspection checklist',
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
      group: 'Events',
      more: 'Let a group decide quickly. Change the choices and use it for any vote.',
      inside: ['One vote for each person', 'Days in order of preference'],
      words: 'poll vote food',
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
    },
    {
      id: 'application',
      name: 'Job application',
      about: 'Everything you need to know about someone who applies',
      group: 'Work',
      more: 'Ask everyone who applies the same questions, so that you can compare them fairly.',
      inside: ['Contact details and experience', 'When they can start and work', 'A place for a resume'],
      words: 'hiring recruitment career employment',
      theme: 'ocean',
      description: 'Thank you for your interest in working with us. This takes about ten minutes.',
      questions: [
        part('About you', ''),
        short('Full name', must),
        short('Phone or email', must),
        part('The job', ''),
        choice('Which job is it?', ['Shop', 'Workshop', 'Office'], must),
        date('When could you start?'),
        many('Which days can you work?', ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
        long('Tell us about your experience', must),
        long('Why would you like to work here?'),
        { type: 'file', label: 'Your resume', most: 2, megabytes: 10 }
      ]
    },
    {
      id: 'leave',
      name: 'Leave request',
      about: 'Ask for time off, with dates and a reason',
      group: 'Work',
      more: 'One clear way to ask for a holiday or a day off, with dates and who takes over.',
      inside: ['Kind of leave', 'First and last day', 'Who does the work meanwhile'],
      words: 'holiday vacation time off absence',
      theme: 'lagoon',
      description: 'Please ask at least two weeks before a holiday.',
      questions: [
        short('Your name', must),
        choice('What kind of leave?', ['Holiday', 'Family', 'Study', 'Without pay', 'Something else'], must),
        date('First day away', must),
        date('Last day away', must),
        short('Who takes over your work?'),
        long('Is there anything else we should know?')
      ]
    },
    {
      id: 'help',
      name: 'Help request',
      about: 'What is broken, where, and how urgent it is',
      group: 'Work',
      more: 'Let people report a problem with a computer, a machine or a room, with a photo.',
      inside: ['What is wrong and where', 'How urgent it is', 'Space for photos'],
      words: 'it support repair maintenance ticket problem',
      theme: 'grape',
      description: 'Tell us what is wrong. We look at every request the same day.',
      questions: [
        short('Your name', must),
        choice('What is it about?', ['Computer', 'Phone or internet', 'Machine', 'Room or building'], must),
        short('Where is it?', { ...must, hint: 'For example: workshop, second bench' }),
        long('What happens?', must),
        choice('How urgent is it?', ['I cannot work', 'It slows me down', 'It can wait'], must),
        { type: 'file', label: 'Photos', most: 3, megabytes: 10 }
      ]
    },
    {
      id: 'volunteer',
      name: 'Volunteer sign-up',
      about: 'Who can help, when, and with what',
      group: 'Events',
      more: 'Find helpers for a school, a club or a festival, and see who can do what.',
      inside: ['Days and times', 'What people like to do', 'Someone to call in an emergency'],
      words: 'helpers charity club school community',
      theme: 'coral',
      description: 'Every hour helps. Thank you for giving us some of yours.',
      questions: [
        short('Your name', must),
        short('Phone', must),
        many('When can you help?', ['Friday evening', 'Saturday morning', 'Saturday afternoon', 'Sunday'], must),
        many('What would you like to do?', ['Set up and clean up', 'Food and drinks', 'Welcome guests', 'Look after children', 'Drive']),
        choice('Have you helped before?', ['Yes', 'No, this is my first time']),
        short('Who should we call in an emergency?')
      ]
    },
    {
      id: 'after-event',
      name: 'Event feedback',
      about: 'How your guests liked the day',
      group: 'Events',
      more: 'Ask your guests right after an event, while they still remember it.',
      inside: ['Stars for the whole day', 'Agree or disagree with four statements', 'Ideas for next time'],
      words: 'conference workshop survey review',
      theme: 'berry',
      description: 'You were there. Tell us how it was.',
      questions: [
        stars('How was the event?', must),
        {
          type: 'likert',
          label: 'How much do you agree?',
          statements: ['It was easy to find', 'The program was interesting', 'The food was good', 'I met new people'],
          options: AGREE,
          required: true
        },
        choice('How long was it?', ['Too short', 'Just right', 'Too long']),
        {
          type: 'nps',
          label: 'How likely are you to come again?',
          required: true
        },
        long('What should we do differently next time?')
      ]
    },
    // Its things to borrow come from the studio handbook in WordCraft (MIT, see THIRD_PARTY_NOTICES.md).
    {
      id: 'booking',
      name: 'Equipment booking',
      about: 'Who needs what, on which day and for how long',
      group: 'Work',
      more: 'Let people in a studio, a club or a team book the things they share.',
      inside: ['What to book', 'Day, time and how long', 'The rules in one line'],
      words: 'reservation borrow studio tools club artcraft wordcraft',
      theme: 'lagoon',
      description: 'Please book the kiln at least 48 hours before. Clean as you go.',
      questions: [
        short('Your name', must),
        choice('What would you like to book?', ['Etching press', 'Kiln', 'Large-format printer', 'Light table'], must),
        date('Which day?', must),
        choice('When?', ['Morning', 'Afternoon', 'Evening'], must),
        choice('Have you used it before?', ['Yes', 'No, please show me']),
        long('Anything we should know?')
      ]
    },
    {
      id: 'market-research',
      name: 'Market research',
      about: 'What people buy, why, and what they would pay',
      group: 'Business',
      more: 'Ask people about a product before you make it: what they use now, what annoys them and what a better one is worth.',
      inside: ['What people use today', 'Agree or disagree with four statements', 'What a fair price is'],
      words: 'survey customers product price research',
      theme: 'grape',
      description: 'There are no wrong answers. This takes about three minutes.',
      questions: [
        choice('How often do you buy coffee to take away?', ['Every day', 'A few times a week', 'A few times a month', 'Almost never'], must),
        many('What matters most to you?', ['Taste', 'Price', 'Speed', 'Close to me', 'Less waste']),
        {
          type: 'likert',
          label: 'How much do you agree?',
          statements: ['I would bring my own cup', 'I like to try new kinds', 'I order ahead when I can', 'I pay more for better coffee'],
          options: AGREE,
          required: true
        },
        choice('What is a fair price for a cup?', ['Under $4', '$4 to $5', '$5 to $6', 'More than $6']),
        long('What would make you change your usual place?')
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

  // What the New page shows. "source" is what a picture is compared with.
  const items = Object.freeze(TEMPLATES.map(({ id, name, group, more, inside, words }) => ({ id, name, group, about: more, inside, words, pictures: 1 })));
  const source = id => {
    const { group, more, inside, words, about, ...rest } = TEMPLATES.find(item => item.id === id);
    return rest;
  };

  return Object.freeze({
    items,
    source,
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
