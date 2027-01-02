/**
 * The texts of the guide. Names of buttons and keys are written **Name** and stay in English, as on the screen.
 * A clip is clips/<name>.mp4, with a picture of the same name.
 */
(() => {
  const GUIDE_TOPICS = [
    {
      id: 'start',
      title: { en: 'Start here', vi: 'Bắt đầu' },
      items: [
        {
          id: 'open-video',
          title: { en: '1. Open a video on YouTube', vi: '1. Mở một video trên YouTube' },
          steps: {
            en: ['Choose a video in the language you are learning. It needs subtitles.', 'If YouTube was already open, reload the page once.'],
            vi: ['Chọn một video bằng ngôn ngữ bạn đang học. Video cần có phụ đề.', 'Nếu YouTube đang mở sẵn, hãy tải lại trang một lần.']
          },
          link: { url: 'https://www.youtube.com/', label: { en: 'Open YouTube', vi: 'Mở YouTube' } }
        },
        {
          id: 'turn-on-cc',
          title: { en: '2. Turn on CC', vi: '2. Bật CC' },
          steps: {
            en: ['Press **CC** in the YouTube player and play the video.', 'Two lines appear: what is said, and what it means in your language.'],
            vi: ['Bấm **CC** trên trình phát YouTube rồi phát video.', 'Hai dòng sẽ hiện ra: câu được nói, và nghĩa bằng tiếng Việt.']
          },
          note: {
            en: 'Another language? Click the Watchword icon next to the address bar, open **Settings**, and change **Translate to**.',
            vi: 'Muốn dùng ngôn ngữ khác? Bấm biểu tượng Watchword cạnh thanh địa chỉ, mở **Settings** và đổi **Translate to**.'
          },
          clip: { name: 'subtitles', shape: 'wide' }
        },
        {
          id: 'first-word',
          title: { en: '3. Double-click a word', vi: '3. Bấm đúp vào một từ' },
          steps: {
            en: ['Double-click any word in the subtitles. The video stops and a card shows its meaning.', 'The word is saved for you. Find it under **Words** in the popup.'],
            vi: ['Bấm đúp vào một từ trong phụ đề. Video dừng lại và hiện nghĩa của từ.', 'Từ được lưu lại cho bạn. Xem lại trong **Words** của tiện ích.']
          },
          note: { en: 'That is all you need. Come back here when you want to do more.', vi: 'Vậy là đủ để bắt đầu. Khi muốn dùng nhiều hơn, hãy quay lại đây.' }
        }
      ]
    },
    {
      id: 'watch',
      title: { en: 'Watching', vi: 'Xem video' },
      items: [
        {
          id: 'line-keys',
          title: { en: 'Move line by line', vi: 'Chuyển từng câu' },
          steps: {
            en: ['Press **A** for the line before, **S** to hear this line again, and **D** for the next line.', 'Forgot a key? Press **?** at the top right of the video.'],
            vi: ['Bấm **A** để về câu trước, **S** để nghe lại câu này, và **D** để sang câu sau.', 'Quên phím? Bấm **?** ở góc trên bên phải video.']
          },
          clip: { name: 'keys', shape: 'wide' }
        },
        {
          id: 'loop',
          title: { en: 'Repeat a line until you catch it', vi: 'Lặp một câu cho đến khi nghe ra' },
          steps: {
            en: ['Move the mouse over the subtitles and press **🔁**, or press **R** on the keyboard.', 'Press it again to stop. **A** and **D** stop it too.'],
            vi: ['Đưa chuột lên phụ đề rồi bấm **🔁**, hoặc bấm phím **R**.', 'Bấm lần nữa để dừng. Phím **A** và **D** cũng dừng lặp.']
          },
          clip: { name: 'loop', shape: 'wide' }
        },
        {
          id: 'speed',
          title: { en: 'Slow it down', vi: 'Phát chậm lại' },
          steps: {
            en: ['Move the mouse over the subtitles and press **1×**. It changes to 0.75×, then 0.5×, then back.'],
            vi: ['Đưa chuột lên phụ đề rồi bấm **1×**. Tốc độ đổi sang 0.75×, rồi 0.5×, rồi trở lại bình thường.']
          },
          clip: { name: 'speed', shape: 'wide' }
        },
        {
          id: 'blur',
          title: { en: 'Guess first, then check', vi: 'Đoán trước, rồi kiểm tra' },
          steps: {
            en: ['In the popup, open **Settings**, then **Subtitles**, and turn on **Blur translation (hover or press V)**.', 'While you watch, press **V** or move the mouse over the line to see the translation.'],
            vi: ['Trong tiện ích, mở **Settings**, rồi **Subtitles**, và bật **Blur translation (hover or press V)**.', 'Khi xem, bấm **V** hoặc đưa chuột lên dòng dịch để xem nghĩa.']
          },
          clip: { name: 'blur', shape: 'wide' }
        },
        {
          id: 'move',
          title: { en: 'Move the subtitles', vi: 'Di chuyển phụ đề' },
          steps: {
            en: ['Move the mouse over the subtitles and drag **⋮⋮** to where you like.', 'Double-click **⋮⋮** to put them back.'],
            vi: ['Đưa chuột lên phụ đề rồi kéo **⋮⋮** đến chỗ bạn thích.', 'Bấm đúp vào **⋮⋮** để đưa về chỗ cũ.']
          },
          clip: { name: 'move', shape: 'wide' }
        },
        {
          id: 'look',
          title: { en: 'Change the size, colours and sounds', vi: 'Đổi cỡ chữ, màu sắc và phiên âm' },
          steps: {
            en: [
              'Open **Settings**, then **Subtitles**. Choose the **Font size**, four colours and the **Background opacity**.',
              'Turn on **Show pronunciation above words** and choose a **Pronunciation style**.',
              'Turn off **Highlight words as they are spoken** if you prefer still text.',
              'Press **Reset Default Colors** to go back.'
            ],
            vi: [
              'Mở **Settings**, rồi **Subtitles**. Chọn cỡ chữ ở **Font size**, bốn màu sắc và độ đậm của nền ở **Background opacity**.',
              'Bật **Show pronunciation above words** để hiện phiên âm, rồi chọn kiểu ở **Pronunciation style**.',
              'Tắt **Highlight words as they are spoken** nếu bạn không muốn chữ sáng lên.',
              'Bấm **Reset Default Colors** để quay về màu ban đầu.'
            ]
          },
          clip: { name: 'look', shape: 'wide' }
        },
        {
          id: 'on-off',
          title: { en: 'Turn the subtitles on or off', vi: 'Bật hoặc tắt phụ đề' },
          steps: {
            en: ['Press **DS** in the YouTube player, or the **Subtitles** switch at the top of the popup.'],
            vi: ['Bấm **DS** trên trình phát YouTube, hoặc công tắc **Subtitles** ở đầu tiện ích.']
          }
        },
        {
          id: 'phone',
          title: { en: 'On an iPhone', vi: 'Trên iPhone' },
          steps: {
            en: ['Open the video in Safari, not in the YouTube app, and turn on **CC**.', 'Hold the phone upright to read under the video, or sideways to fill the screen.', 'Tap a word once to see what it means.'],
            vi: ['Mở video trong Safari, không phải ứng dụng YouTube, và bật **CC**.', 'Cầm dọc để đọc phụ đề dưới video, hoặc xoay ngang để xem toàn màn hình.', 'Chạm một lần vào từ để xem nghĩa.']
          },
          note: { en: 'Turn the phone instead of using YouTube’s own fullscreen button, which hides these subtitles.', vi: 'Hãy xoay điện thoại thay vì bấm nút toàn màn hình của YouTube, vì nút đó làm mất phụ đề này.' }
        }
      ]
    },
    {
      id: 'translate',
      title: { en: 'Translation', vi: 'Cách dịch' },
      items: [
        {
          id: 'which',
          title: { en: 'Which one is right for you?', vi: 'Nên chọn cách nào?' },
          steps: {
            en: [
              'Free: works straight away. The meaning is right, but it can sound stiff.',
              'Your own key: Gemini or Claude reads the lines before it and the video’s title, so it sounds more natural. You pay the AI company for what you use.',
              'Cloud: the same AI through your account, with no key. Only for accounts the server allows.'
            ],
            vi: [
              'Miễn phí: dùng được ngay. Dịch đúng nghĩa nhưng đôi khi nghe cứng.',
              'Key của bạn: Gemini hoặc Claude đọc cả các câu trước và tên video, nên dịch tự nhiên hơn. Dùng bao nhiêu, bạn trả cho hãng AI bấy nhiêu.',
              'Cloud: cũng là AI đó nhưng qua tài khoản của bạn, không cần key. Chỉ dành cho tài khoản được máy chủ cho phép.'
            ]
          },
          note: { en: 'You choose once. It is used for subtitles, words, grammar and writing.', vi: 'Bạn chỉ chọn một lần. Lựa chọn này dùng cho phụ đề, tra từ, ngữ pháp và bài viết.' },
          clip: { name: 'engines', shape: 'tall' }
        },
        {
          id: 'free',
          title: { en: 'Set up free translation', vi: 'Dùng bản dịch miễn phí' },
          steps: {
            en: [
              'Click the Watchword icon, open **Settings**, then **AI & translation**.',
              'Choose Microsoft (recommended), Google, or Chrome’s own translator, which works on your computer.',
              'For Chrome’s own translator, press **Test** once.'
            ],
            vi: [
              'Bấm biểu tượng Watchword, mở **Settings**, rồi **AI & translation**.',
              'Chọn Microsoft (nên dùng), Google, hoặc trình dịch có sẵn trong Chrome, chạy ngay trên máy bạn.',
              'Nếu chọn trình dịch của Chrome, bấm **Test** một lần.'
            ]
          }
        },
        {
          id: 'gemini-key',
          title: { en: 'Set up Gemini with your own key', vi: 'Dùng Gemini với key của bạn' },
          steps: {
            en: [
              'In **AI & translation**, choose **Gemini AI (Google API Key)**.',
              'Press **get a key**. Sign in to Google, create a key and copy it.',
              'Paste it into the **Gemini API key** box and press **Test**.',
              'When the test works, open a YouTube video. A ✦ in front of a translation means the AI wrote it.'
            ],
            vi: [
              'Trong **AI & translation**, chọn **Gemini AI (Google API Key)**.',
              'Bấm **get a key**. Đăng nhập Google, tạo một key rồi sao chép.',
              'Dán vào ô **Gemini API key** rồi bấm **Test**.',
              'Khi kiểm tra thành công, mở một video YouTube. Dấu ✦ trước câu dịch nghĩa là AI đã dịch câu đó.'
            ]
          },
          note: { en: 'Keep your key secret, like a password. It is saved only in this browser.', vi: 'Hãy giữ kín key như mật khẩu. Key chỉ được lưu trong trình duyệt này.' }
        },
        {
          id: 'claude-key',
          title: { en: 'Set up Claude with your own key', vi: 'Dùng Claude với key của bạn' },
          steps: {
            en: [
              'In **AI & translation**, choose **Claude AI (Anthropic API Key)**.',
              'Press **get a key**. Sign in to Anthropic, create a key and copy it. Your account needs credit.',
              'Paste it into the **Claude API key** box and press **Test**.'
            ],
            vi: [
              'Trong **AI & translation**, chọn **Claude AI (Anthropic API Key)**.',
              'Bấm **get a key**. Đăng nhập Anthropic, tạo một key rồi sao chép. Tài khoản của bạn cần có sẵn tiền.',
              'Dán vào ô **Claude API key** rồi bấm **Test**.'
            ]
          }
        },
        {
          id: 'cloud',
          title: { en: 'Set up Cloud AI', vi: 'Dùng Cloud AI' },
          steps: {
            en: ['Sign in first, under **Account & sync**.', 'In **AI & translation**, choose a Cloud engine: Claude or Gemini.', 'Press **Test**. If your account isn’t allowed, ask the person who runs the server.'],
            vi: ['Trước tiên, đăng nhập trong **Account & sync**.', 'Trong **AI & translation**, chọn một loại Cloud: Claude hoặc Gemini.', 'Bấm **Test**. Nếu tài khoản chưa được phép, hãy hỏi người quản lý máy chủ.']
          }
        },
        {
          id: 'save-money',
          title: { en: 'Spend less on AI', vi: 'Tiết kiệm chi phí AI' },
          steps: {
            en: ['Under **Use AI for**, choose **Everything except subtitles (saves cost)**.', 'Subtitles are then translated for free, and the AI helps only with words, grammar and writing.'],
            vi: ['Ở mục **Use AI for**, chọn **Everything except subtitles (saves cost)**.', 'Khi đó phụ đề được dịch miễn phí, còn AI chỉ giúp tra từ, ngữ pháp và bài viết.']
          }
        },
        {
          id: 'ai-busy',
          title: { en: 'When the AI is busy', vi: 'Khi AI bận' },
          steps: {
            en: [
              'A message on the video tells you why. Microsoft translates for now, and the AI is tried again by itself.',
              'If a video was translated badly, press **Clear cached video translations** under **AI & translation**, then reload the video.'
            ],
            vi: [
              'Một thông báo trên video cho bạn biết lý do. Microsoft tạm dịch thay, và AI sẽ tự được thử lại.',
              'Nếu một video dịch chưa tốt, bấm **Clear cached video translations** trong **AI & translation**, rồi tải lại video.'
            ]
          }
        }
      ]
    },
    {
      id: 'words',
      title: { en: 'Words', vi: 'Từ vựng' },
      items: [
        {
          id: 'look-up',
          title: { en: 'Look up a word or a phrase', vi: 'Tra từ hoặc cụm từ' },
          steps: {
            en: ['Double-click a word, or drag over several words that belong together.', 'The card shows what it means in this sentence. With AI, it also explains the words in this scene.', 'Press **Esc** to close the card and go on watching.'],
            vi: ['Bấm đúp vào một từ, hoặc kéo chuột qua cả cụm từ.', 'Thẻ từ hiện nghĩa đúng trong câu này. Nếu dùng AI, thẻ còn giải thích từ trong cảnh phim.', 'Bấm **Esc** để đóng thẻ và xem tiếp.']
          },
          note: { en: 'In Firefox, one click is enough.', vi: 'Trong Firefox, chỉ cần bấm một lần.' },
          clip: { name: 'phrase', shape: 'wide' }
        },
        {
          id: 'explain-grammar',
          title: { en: 'Ask why a sentence is built this way', vi: 'Hỏi vì sao câu được nói như vậy' },
          steps: {
            en: ['In the card, press **🧠 Explain grammar**.', 'The AI explains the structure, the tense and any idioms in your language.'],
            vi: ['Trong thẻ từ, bấm **🧠 Explain grammar**.', 'AI giải thích cấu trúc, thì và thành ngữ bằng tiếng Việt.']
          },
          note: { en: 'This needs Gemini or Claude.', vi: 'Tính năng này cần Gemini hoặc Claude.' },
          clip: { name: 'grammar', shape: 'wide' }
        },
        {
          id: 'saving',
          title: { en: 'Choose what is saved', vi: 'Chọn từ nào được lưu' },
          steps: {
            en: ['Words you look up are saved by themselves. To choose each time, open **Settings**, then **Learning**, and turn off **Auto-save looked-up words**.', 'To keep the video running while you look up a word, turn off **Pause video on word lookup**.'],
            vi: ['Từ bạn tra được tự động lưu. Muốn tự chọn từng từ, mở **Settings**, rồi **Learning**, và tắt **Auto-save looked-up words**.', 'Muốn video vẫn chạy khi tra từ, tắt **Pause video on word lookup**.']
          }
        },
        {
          id: 'word-list',
          title: { en: 'Find your saved words', vi: 'Xem lại từ đã lưu' },
          steps: {
            en: ['Open **Words** in the popup. Each word keeps the sentence and the video it came from.', 'Click the time under a word to go back to that moment in the video.', 'Use the search box, or show only **Learning** or **Mastered**.', 'Press **More about this word** to see which part to say louder, other meanings, how it is used in your sentence, and **Explain grammar**.'],
            vi: ['Mở **Words** trong tiện ích. Mỗi từ được lưu cùng câu và video của nó.', 'Bấm vào thời gian dưới từ để quay lại đúng đoạn video đó.', 'Dùng ô tìm kiếm, hoặc chỉ hiện **Learning** hay **Mastered**.', 'Bấm **More about this word** để xem phần cần đọc to, các nghĩa khác, cách dùng trong câu và **Explain grammar**.']
          },
          clip: { name: 'word-list', shape: 'tall' }
        },
        {
          id: 'add-word',
          title: { en: 'Add a word yourself', vi: 'Tự thêm từ' },
          steps: {
            en: [
              'Open **Words**, then **Add a word**.',
              'Write a word and press **Look up**. Choose the meaning you want, then press **+ Save to vocabulary**.',
              'For the exact meaning, also write the sentence where you found it. It is saved with the word.',
              'With only a sentence, you see what it means. Press a word in it, or drag over several.'
            ],
            vi: [
              'Mở **Words**, rồi mở **Add a word**.',
              'Viết một từ rồi bấm **Look up**. Chọn nghĩa bạn cần, rồi bấm **+ Save to vocabulary**.',
              'Muốn có nghĩa chính xác, viết thêm câu có từ đó. Câu sẽ được lưu cùng với từ.',
              'Nếu chỉ viết một câu, bạn sẽ thấy nghĩa của cả câu. Bấm vào một từ, hoặc kéo qua cả cụm.'
            ]
          },
          note: {
            en: 'The details need Gemini or Claude. Is a saved meaning wrong? Press **✎** next to the word. Your reviews stay.',
            vi: 'Phần chi tiết cần Gemini hoặc Claude. Nghĩa đã lưu bị sai? Bấm **✎** cạnh từ đó. Tiến độ ôn tập vẫn được giữ.'
          },
          clip: { name: 'add-word', shape: 'tall' }
        },
        {
          id: 'review',
          title: { en: 'Review when it is time', vi: 'Ôn từ đúng lúc' },
          steps: {
            en: ['Open **Review**. The word is missing from its sentence: try to remember it.', 'Press **Show Answer**, then **Good ✓** if you knew it or **Again (10m)** if you didn’t.', 'Words you know come back later and later.'],
            vi: ['Mở **Review**. Từ cần nhớ bị ẩn trong câu: hãy cố nhớ lại.', 'Bấm **Show Answer**, rồi bấm **Good ✓** nếu bạn nhớ, **Again (10m)** nếu bạn quên.', 'Từ đã nhớ sẽ quay lại thưa dần.']
          },
          clip: { name: 'review', shape: 'tall' }
        },
        {
          id: 'export',
          title: { en: 'Take your words to Anki or a spreadsheet', vi: 'Mang từ vựng sang Anki hoặc bảng tính' },
          steps: {
            en: ['In **Words**, press **Anki** for flashcards or **CSV** for a spreadsheet. A file is downloaded.'],
            vi: ['Trong **Words**, bấm **Anki** để tạo thẻ ghi nhớ hoặc **CSV** để mở bằng bảng tính. Một file sẽ được tải về.']
          }
        }
      ]
    },
    {
      id: 'speaking',
      title: { en: 'Speaking', vi: 'Luyện nói' },
      items: [
        {
          id: 'say-word',
          title: { en: 'Practise one word', vi: 'Luyện một từ' },
          steps: {
            en: ['Click a word once. You hear the speaker say it.', 'When you see “Your turn”, say it out loud.', 'You get a score, and see what was heard. Press **🔊 Listen** or **↻ Try again**.'],
            vi: ['Bấm một lần vào từ. Bạn sẽ nghe người trong video nói từ đó.', 'Khi thấy “Your turn”, hãy đọc to.', 'Bạn nhận được điểm và thấy máy nghe ra gì. Bấm **🔊 Listen** hoặc **↻ Try again**.']
          },
          note: { en: 'Works in Chrome, Edge and Safari. The first time, allow the microphone for YouTube.', vi: 'Dùng được trong Chrome, Edge và Safari. Lần đầu, hãy cho phép YouTube dùng micro.' }
        },
        {
          id: 'say-line',
          title: { en: 'Say the whole line', vi: 'Đọc cả câu' },
          steps: {
            en: ['Move the mouse over the subtitles and press **🎤**.', 'Say the line. Green words were heard, red ones were not.'],
            vi: ['Đưa chuột lên phụ đề rồi bấm **🎤**.', 'Đọc to cả câu. Từ màu xanh là máy nghe ra, từ màu đỏ là chưa rõ.']
          },
          clip: { name: 'say-line', shape: 'wide' }
        },
        {
          id: 'shadowing',
          title: { en: 'Repeat after every line', vi: 'Nói theo từng câu' },
          steps: {
            en: ['Open **Settings**, then **Learning**, and turn on **Shadowing: pause after each line**.', 'The video stops after each line, so you can copy it. Press **Space** to go on or **S** to hear it again.'],
            vi: ['Mở **Settings**, rồi **Learning**, và bật **Shadowing: pause after each line**.', 'Video dừng sau mỗi câu để bạn nói theo. Bấm **Space** để tiếp tục, hoặc **S** để nghe lại.']
          }
        }
      ]
    },
    {
      id: 'write',
      title: { en: 'Writing', vi: 'Viết' },
      items: [
        {
          id: 'fix',
          title: { en: 'Fix a sentence', vi: 'Sửa một câu' },
          steps: {
            en: ['Open **Write** in the popup and type or paste a sentence.', 'Choose who checks it, then press **Fix it**.', 'You see the corrected sentence and the reason for each change. Press **Copy** to use it.'],
            vi: ['Mở **Write** trong tiện ích, gõ hoặc dán một câu.', 'Chọn ai sẽ kiểm tra, rồi bấm **Fix it**.', 'Bạn thấy câu đã sửa và lý do của từng chỗ. Bấm **Copy** để dùng câu đó.']
          },
          note: { en: '**Free** checks English only. Gemini and Claude check any language.', vi: '**Free** chỉ kiểm tra tiếng Anh. Gemini và Claude kiểm tra được mọi ngôn ngữ.' },
          clip: { name: 'write', shape: 'tall' }
        },
        {
          id: 'other-ways',
          title: { en: 'Say it another way', vi: 'Viết theo cách khác' },
          steps: {
            en: ['Check your sentence with Gemini or Claude.', 'Below the correction you find a formal, a casual and a clearer version.'],
            vi: ['Kiểm tra câu bằng Gemini hoặc Claude.', 'Dưới câu đã sửa có thêm ba cách viết: trang trọng, thân mật và rõ ràng hơn.']
          },
          clip: { name: 'other-ways', shape: 'tall' }
        },
        {
          id: 'ielts',
          title: { en: 'Write for an IELTS band', vi: 'Viết theo band IELTS' },
          steps: {
            en: ['Choose Gemini or Claude, then up to three bands under **IELTS band**.', 'Press **Fix it** to see your sentence written at each level.'],
            vi: ['Chọn Gemini hoặc Claude, rồi chọn tối đa ba band ở **IELTS band**.', 'Bấm **Fix it** để xem câu của bạn được viết ở từng trình độ.']
          },
          note: { en: 'Written by AI to match the level. It is not an official score.', vi: 'Do AI viết theo trình độ đó, không phải điểm chính thức.' },
          clip: { name: 'ielts', shape: 'tall' }
        }
      ]
    },
    {
      id: 'websites',
      title: { en: 'Other websites', vi: 'Trang web khác' },
      items: [
        {
          id: 'highlight',
          title: { en: 'See your words on any page', vi: 'Thấy từ đã lưu trên mọi trang' },
          steps: {
            en: ['Open **Settings**, then **On other websites**, and turn on **Highlight my saved words**. Your browser asks for access.', 'Reload the pages that are already open.', 'Your saved words are now marked. Double-click any word to look it up.'],
            vi: ['Mở **Settings**, rồi **On other websites**, và bật **Highlight my saved words**. Trình duyệt sẽ xin quyền truy cập.', 'Tải lại những trang đang mở.', 'Từ đã lưu sẽ được đánh dấu. Bấm đúp vào từ bất kỳ để tra nghĩa.']
          },
          note: { en: 'The Watchword website is left out, because it already shows your words.', vi: 'Trang web Watchword không bị đánh dấu, vì ở đó đã có sẵn từ của bạn.' },
          clip: { name: 'highlight', shape: 'wide' }
        },
        {
          id: 'checker',
          title: { en: 'Check your English while you type', vi: 'Kiểm tra tiếng Anh khi gõ' },
          steps: {
            en: ['In the same place, turn on **Check my writing (English)**.', 'Type in an email or a comment. Mistakes are underlined.', 'Click an underlined word and choose the correction, or press **Ignore**.'],
            vi: ['Cũng ở đó, bật **Check my writing (English)**.', 'Gõ email hoặc bình luận. Chỗ sai được gạch chân.', 'Bấm vào từ bị gạch chân và chọn cách sửa, hoặc bấm **Ignore** để bỏ qua.']
          },
          note: { en: 'This check runs on your computer. Your text is not sent anywhere.', vi: 'Việc kiểm tra chạy ngay trên máy bạn. Nội dung không được gửi đi đâu.' },
          clip: { name: 'checker', shape: 'wide' }
        }
      ]
    },
    {
      id: 'account',
      title: { en: 'Account and updates', vi: 'Tài khoản và cập nhật' },
      items: [
        {
          id: 'sync',
          title: { en: 'Use your words on every device', vi: 'Dùng từ vựng trên mọi thiết bị' },
          steps: {
            en: ['Open **Settings**, then **Account & sync**.', 'Type the server address and press **Connect**. Ask the person who runs it for the address.', 'Press **Register** the first time, or **Sign In** if you have an account.', 'Your words and subtitles are now also on the Watchword website, your phone and your TV.'],
            vi: ['Mở **Settings**, rồi **Account & sync**.', 'Nhập địa chỉ máy chủ rồi bấm **Connect**. Hãy hỏi người quản lý máy chủ để biết địa chỉ.', 'Lần đầu bấm **Register**, đã có tài khoản thì bấm **Sign In**.', 'Từ vựng và phụ đề của bạn giờ có cả trên trang web Watchword, điện thoại và TV.']
          },
          note: { en: 'You don’t need an account to watch, look up words, review or write.', vi: 'Bạn không cần tài khoản để xem video, tra từ, ôn tập hay viết.' }
        },
        {
          id: 'language',
          title: { en: 'English or Vietnamese', vi: 'Tiếng Việt hoặc tiếng Anh' },
          steps: {
            en: ['Open **Settings** and choose a language under **Menus and messages**.', 'The popup, the controls on YouTube and this guide change at once.'],
            vi: ['Mở **Settings** rồi chọn ngôn ngữ ở mục **Menus and messages**.', 'Tiện ích, các nút trên YouTube và hướng dẫn này sẽ đổi ngay.']
          }
        },
        {
          id: 'update',
          title: { en: 'Update without losing your settings', vi: 'Cập nhật mà không mất cài đặt' },
          steps: {
            en: ['Download the new version and unzip it.', 'Open **chrome://extensions**, press **Load unpacked** and choose the new folder. It takes the place of the old version.', 'Never remove the old version first. That is what deletes your settings.'],
            vi: ['Tải phiên bản mới về rồi giải nén.', 'Mở **chrome://extensions**, bấm **Load unpacked** và chọn thư mục mới. Bản mới sẽ thay thế bản cũ.', 'Đừng gỡ bản cũ trước, vì làm vậy sẽ xóa hết cài đặt của bạn.']
          },
          link: { url: 'https://github.com/cuongcody/dual-subtitle-learner/releases/latest', label: { en: 'Open the download page', vi: 'Mở trang tải về' } }
        }
      ]
    }
  ];

  globalThis.DSL_GUIDE_TOPICS = GUIDE_TOPICS;
  if (typeof module !== 'undefined' && module.exports) module.exports = GUIDE_TOPICS;
})();
