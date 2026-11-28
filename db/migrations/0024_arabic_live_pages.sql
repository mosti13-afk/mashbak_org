-- Arabic review of the live public pages, second pass (Mostafa approved the 29 rows on 15 Nov 2026; PLAN D72; the
-- rows are L1 to L29 in the review document). The texts of the programs, the FAQ, the About sections and the member
-- stories live in the database (the content seed only inserts what is missing), so this file brings them in line with
-- the seed. Every statement replaces one seeded fragment where it still stands: a text an admin rewrote is left as it
-- is, and running the file twice changes nothing. A fragment that ends or starts with a double quote is a whole line
-- of a list. English and Hebrew change in one place only: the FAQ answer that said the join form has three steps (L1).

-- L2
update public.programs set title = replace(title::text, 'عَ قد التحدّي', 'عَ قدّ التحدّي')::jsonb
 where position('عَ قد التحدّي' in title::text) > 0;
update public.programs set body = replace(body::text, 'عَ قد التحدّي', 'عَ قدّ التحدّي')::jsonb
 where position('عَ قد التحدّي' in body::text) > 0;
-- L3
update public.programs set target_audience = replace(target_audience::text, 'ومنفتح على التعلّم والإرشاد بين الثقافات"', 'وينفتح على التعلّم والإرشاد بين الثقافات"')::jsonb
 where position('ومنفتح على التعلّم والإرشاد بين الثقافات"' in target_audience::text) > 0;
-- L6
update public.programs set summary = replace(summary::text, 'تدريب مكثّف مخصّص لمدراء في بداية طريقهم الإدارية ولمهنيين يشقّون طريقهم نحو أدوار إدارية في أماكن عملهم.', 'تدريب مكثّف لمدراء ومديرات في بداية الطريق الإدارية، ولمهنيين ومهنيات يتقدّمون نحو أدوار إدارية في أماكن عملهم.')::jsonb
 where position('تدريب مكثّف مخصّص لمدراء في بداية طريقهم الإدارية ولمهنيين يشقّون طريقهم نحو أدوار إدارية في أماكن عملهم.' in summary::text) > 0;
-- L7
update public.programs set target_audience = replace(target_audience::text, '"مدراء في بداية طريقهم الإدارية"', '"مدراء ومديرات في بداية الطريق الإدارية"')::jsonb
 where position('"مدراء في بداية طريقهم الإدارية"' in target_audience::text) > 0;
update public.programs set benefits = replace(benefits::text, '"تشبيك مهني بين المشاركين"', '"تشبيك مهني بين المشاركين والمشاركات"')::jsonb
 where position('"تشبيك مهني بين المشاركين"' in benefits::text) > 0;
-- L8
update public.programs set summary = replace(summary::text, 'للمحاسبين والمدققين والمهنيين في عالم المالية.', 'للمحاسبين والمحاسبات ومدققي الحسابات والعاملين في المالية.')::jsonb
 where position('للمحاسبين والمدققين والمهنيين في عالم المالية.' in summary::text) > 0;
update public.programs set target_audience = replace(target_audience::text, '"محاسبون ومدققو حسابات"', '"محاسبون ومحاسبات ومدققو حسابات"')::jsonb
 where position('"محاسبون ومدققو حسابات"' in target_audience::text) > 0;
update public.programs set target_audience = replace(target_audience::text, '"مهنيون في المالية والرقابة المالية في القطاع الخاص"', '"مهنيون ومهنيات في المالية والرقابة المالية"')::jsonb
 where position('"مهنيون في المالية والرقابة المالية في القطاع الخاص"' in target_audience::text) > 0;
update public.programs set benefits = replace(benefits::text, '"تشبيك بين محاسبين وماليين"', '"تشبيك بين أهل المحاسبة والمالية"')::jsonb
 where position('"تشبيك بين محاسبين وماليين"' in benefits::text) > 0;
-- L9
update public.programs set summary = replace(summary::text, 'تجمع مهنيين عربًا في عالم التكنولوجيا والهايتك لتبادل المعرفة، بناء علاقات مهنية، وتطوير الحضور القيادي في القطاع.', 'تجمع مهنيين ومهنيات عربًا في عالم الهايتك لتبادل المعرفة وبناء علاقات مهنية وتطوير الحضور القيادي في القطاع.')::jsonb
 where position('تجمع مهنيين عربًا في عالم التكنولوجيا والهايتك لتبادل المعرفة، بناء علاقات مهنية، وتطوير الحضور القيادي في القطاع.' in summary::text) > 0;
update public.programs set target_audience = replace(target_audience::text, '"مهنيون عرب في البرمجة، البيانات، المنتج، الأمن السيبراني والتصميم"', '"مهنيون ومهنيات في البرمجة والبيانات وإدارة المنتج والأمن السيبراني والتصميم"')::jsonb
 where position('"مهنيون عرب في البرمجة، البيانات، المنتج، الأمن السيبراني والتصميم"' in target_audience::text) > 0;
update public.programs set benefits = replace(benefits::text, '"تشبيك بين مهنيي الهايتك"', '"تشبيك بين العاملين في الهايتك"')::jsonb
 where position('"تشبيك بين مهنيي الهايتك"' in benefits::text) > 0;
-- L11
update public.programs set summary = replace(summary::text, 'برنامج يفتح المجال أمام أعضاء مشبك للقاء مدراء تنفيذيين من أبرز الشركات، والتعرّف على أفضل الممارسات في عالم القيادة التنفيذية، وبناء قنوات تواصل مباشرة مع قادة الصناعة.', 'برنامج يلتقي فيه أعضاء مشبك مدراء ومديرات تنفيذيين من شركات بارزة، يتعلّمون من تجربتهم في القيادة، ويبنون معهم علاقة مباشرة.')::jsonb
 where position('برنامج يفتح المجال أمام أعضاء مشبك للقاء مدراء تنفيذيين من أبرز الشركات، والتعرّف على أفضل الممارسات في عالم القيادة التنفيذية، وبناء قنوات تواصل مباشرة مع قادة الصناعة.' in summary::text) > 0;
update public.programs set body = replace(body::text, 'في كل لقاء يتعرّف المشاركون والمشاركات على أفضل الممارسات في القيادة التنفيذية، ويبنون قنوات تواصل مباشرة مع قادة الصناعة.', 'في كل لقاء يتعلّم المشاركون والمشاركات من تجربتهم في القيادة، ويبنون معهم علاقة مباشرة.')::jsonb
 where position('في كل لقاء يتعرّف المشاركون والمشاركات على أفضل الممارسات في القيادة التنفيذية، ويبنون قنوات تواصل مباشرة مع قادة الصناعة.' in body::text) > 0;
-- L12
update public.programs set summary = replace(summary::text, 'ندوة تفاعلية مكثفة تهدف إلى تعزيز التواصل المهني وتقوية الروابط بين أعضاء مشبك.', 'ندوة تفاعلية مكثّفة تقرّب أعضاء مشبك بعضهم من بعض وتقوّي علاقاتهم المهنية.')::jsonb
 where position('ندوة تفاعلية مكثفة تهدف إلى تعزيز التواصل المهني وتقوية الروابط بين أعضاء مشبك.' in summary::text) > 0;
update public.programs set body = replace(body::text, 'ندوة تفاعلية مكثّفة تهدف إلى تعزيز التواصل المهني وتقوية الروابط بين أعضاء مشبك.', 'ندوة تفاعلية مكثّفة تقرّب أعضاء مشبك بعضهم من بعض وتقوّي علاقاتهم المهنية.')::jsonb
 where position('ندوة تفاعلية مكثّفة تهدف إلى تعزيز التواصل المهني وتقوية الروابط بين أعضاء مشبك.' in body::text) > 0;
-- L13
update public.programs set summary = replace(summary::text, 'ينظم مشبك خلال السنة ورشات، محاضرات ولقاءات تعليمية مخصصة لأعضاء مشبك وللجمهور الواسع، حول مهارات وأدوات ومعرفة مبتكرة من عوالم الإدارة والمسيرة المهنية.', 'ينظّم مشبك على مدار السنة ورشات ومحاضرات ولقاءات تعليمية، لأعضائه وللمهنيين والمهنيات من خارجه، عن مهارات وأدوات جديدة في الإدارة والمسيرة المهنية.')::jsonb
 where position('ينظم مشبك خلال السنة ورشات، محاضرات ولقاءات تعليمية مخصصة لأعضاء مشبك وللجمهور الواسع، حول مهارات وأدوات ومعرفة مبتكرة من عوالم الإدارة والمسيرة المهنية.' in summary::text) > 0;
-- L14
update public.programs set target_audience = replace(target_audience::text, '"أعضاء مشبك والجمهور المهني الواسع"', '"أعضاء مشبك ومهنيون ومهنيات من خارجه"')::jsonb
 where position('"أعضاء مشبك والجمهور المهني الواسع"' in target_audience::text) > 0;
update public.programs set body = replace(body::text, 'وبعضها مفتوح للجمهور المهني الواسع', 'وبعضها مفتوح للمهنيين والمهنيات من خارج المجتمع')::jsonb
 where position('وبعضها مفتوح للجمهور المهني الواسع' in body::text) > 0;
-- L15
update public.programs set summary = replace(summary::text, 'فعالية يشارك فيها أعضاء مشبك بتحديات مهمة من أماكن عملهم، غالبًا ما تكون مشتركة ومتشابهة، ويتحاورون حولها بشكل جماعي ومنهجي لإيجاد حلول ومبادرات وآفاق عملية للتعامل معها.', 'لقاء يعرض فيه أعضاء مشبك تحديات حقيقية من أماكن عملهم، كثيرًا ما تكون مشتركة بينهم، ويناقشونها معًا بطريقة منظّمة للوصول إلى حلول ومبادرات عملية.')::jsonb
 where position('فعالية يشارك فيها أعضاء مشبك بتحديات مهمة من أماكن عملهم، غالبًا ما تكون مشتركة ومتشابهة، ويتحاورون حولها بشكل جماعي ومنهجي لإيجاد حلول ومبادرات وآفاق عملية للتعامل معها.' in summary::text) > 0;
update public.programs set body = replace(body::text, 'حولها بشكل جماعي ومنهجي لإيجاد', 'حولها معًا بطريقة منظّمة لإيجاد')::jsonb
 where position('حولها بشكل جماعي ومنهجي لإيجاد' in body::text) > 0;
-- L16
update public.programs set summary = replace(summary::text, 'نشاط التشبيك المركزي والأهم لمجتمع مشبك خلال العام.', 'أكبر لقاء تشبيك لمجتمع مشبك في السنة.')::jsonb
 where position('نشاط التشبيك المركزي والأهم لمجتمع مشبك خلال العام.' in summary::text) > 0;
update public.programs set body = replace(body::text, 'نشاط التشبيك المركزي والأهم لمجتمع مشبك خلال العام.', 'أكبر لقاء تشبيك لمجتمع مشبك في السنة.')::jsonb
 where position('نشاط التشبيك المركزي والأهم لمجتمع مشبك خلال العام.' in body::text) > 0;
update public.programs set benefits = replace(benefits::text, '"تشبيك مركزي على مستوى المجتمع"', '"تشبيك على مستوى المجتمع كله"')::jsonb
 where position('"تشبيك مركزي على مستوى المجتمع"' in benefits::text) > 0;
-- L17
update public.programs set body = replace(body::text, 'ويعيد التأكيد على دور مشبك كمنصة تعزّز القيادة في القطاع الخاص', 'ويؤكّد دور مشبك منصّةً تعزّز القيادة في القطاع الخاص')::jsonb
 where position('ويعيد التأكيد على دور مشبك كمنصة تعزّز القيادة في القطاع الخاص' in body::text) > 0;
-- L18
update public.programs set target_audience = replace(target_audience::text, '"مهنيون ومهنيات عرب مع لقب أكاديمي وخبرة 3 سنوات فأكثر (في بداية الطريق، متوسطو الخبرة وكبار)"', '"مهنيون ومهنيات عرب يحملون شهادة جامعية وخبرة 3 سنوات فأكثر، في أي مرحلة من مسيرتهم"')::jsonb
 where position('"مهنيون ومهنيات عرب مع لقب أكاديمي وخبرة 3 سنوات فأكثر (في بداية الطريق، متوسطو الخبرة وكبار)"' in target_audience::text) > 0;
update public.programs set benefits = replace(benefits::text, '"مرافقة شخصية من مدراء كبار"', '"مرافقة شخصية من مدراء ومديرات كبار"')::jsonb
 where position('"مرافقة شخصية من مدراء كبار"' in benefits::text) > 0;
update public.programs set body = replace(body::text, 'لمهنيين ومهنيات عرب مع لقب أكاديمي وخبرة ثلاث سنوات فأكثر', 'لمهنيين ومهنيات عرب يحملون شهادة جامعية وخبرة ثلاث سنوات فأكثر')::jsonb
 where position('لمهنيين ومهنيات عرب مع لقب أكاديمي وخبرة ثلاث سنوات فأكثر' in body::text) > 0;
-- L22
update public.programs set benefits = replace(benefits::text, '"حواريات مع CFOs وخبراء"', '"حواريات مع مدراء ومديرات ماليين وخبراء"')::jsonb
 where position('"حواريات مع CFOs وخبراء"' in benefits::text) > 0;
-- L23
update public.programs set title = replace(title::text, 'تكLead', 'تكLEAD')::jsonb
 where position('تكLead' in title::text) > 0;
-- L25
update public.programs set body = replace(body::text, 'أكثر من 500 مهني ومهنية عرب من مختلف المجالات.', 'أكثر من 500 من المهنيين والمهنيات العرب من مختلف المجالات.')::jsonb
 where position('أكثر من 500 مهني ومهنية عرب من مختلف المجالات.' in body::text) > 0;
-- L1
update public.faqs set answer = replace(answer::text, 'النموذج قصير ومن ثلاث مراحل: المعلومات الأساسية، ثم الخلفية المهنية، ثم تفضيلات التواصل، ويستغرق بضع دقائق.', 'النموذج قصير من خطوتين: عملك وخبرتك، ثم بياناتك الأساسية، ويستغرق بضع دقائق.')::jsonb
 where position('النموذج قصير ومن ثلاث مراحل: المعلومات الأساسية، ثم الخلفية المهنية، ثم تفضيلات التواصل، ويستغرق بضع دقائق.' in answer::text) > 0;
update public.faqs set answer = replace(answer::text, 'It is a short form in three steps (basic information, your professional background, then your contact preferences) that takes a few minutes.', 'It is a short form in two steps (your work and experience, then your basic details) that takes a few minutes.')::jsonb
 where position('It is a short form in three steps (basic information, your professional background, then your contact preferences) that takes a few minutes.' in answer::text) > 0;
update public.faqs set answer = replace(answer::text, 'זה טופס קצר בשלושה שלבים: פרטים בסיסיים, רקע מקצועי ואז העדפות יצירת קשר, וזה לוקח כמה דקות.', 'זה טופס קצר בשני שלבים: העבודה והניסיון שלך, ואז הפרטים הבסיסיים, וזה לוקח כמה דקות.')::jsonb
 where position('זה טופס קצר בשלושה שלבים: פרטים בסיסיים, רקע מקצועי ואז העדפות יצירת קשר, וזה לוקח כמה דקות.' in answer::text) > 0;
-- L23
update public.faqs set answer = replace(answer::text, 'تكLead', 'تكLEAD')::jsonb
 where position('تكLead' in answer::text) > 0;
-- L4
update public.member_reviews set name = replace(name::text, 'رلى ابو ظلام', 'رلى أبو ظلام')::jsonb
 where position('رلى ابو ظلام' in name::text) > 0;
-- L10
update public.site_settings set value = replace(value::text, 'بدأ مشبك عام 2017 كمجموعة صغيرة داخل كو-إمباكت، واليوم يضم أكثر من 500 مهني ومهنية عرب من مجالات مختلفة.', 'بدأ مشبك عام 2017 مجموعةً صغيرة داخل كو-إمباكت، واليوم يضم أكثر من 500 من المهنيين والمهنيات العرب من مجالات مختلفة.')::jsonb
 where position('بدأ مشبك عام 2017 كمجموعة صغيرة داخل كو-إمباكت، واليوم يضم أكثر من 500 مهني ومهنية عرب من مجالات مختلفة.' in value::text) > 0;
-- L5
update public.site_settings set value = replace(value::text, 'في مشبك لا تختار بين الانتماء لمجتمع والتقدّم المهني.', 'في مشبك لا حاجة إلى الاختيار بين الانتماء إلى مجتمع والتقدّم المهني.')::jsonb
 where position('في مشبك لا تختار بين الانتماء لمجتمع والتقدّم المهني.' in value::text) > 0;
-- L19
update public.site_settings set value = replace(value::text, '"علاقات مهنية ذات جودة"', '"علاقات مهنية متينة"')::jsonb
 where position('"علاقات مهنية ذات جودة"' in value::text) > 0;
update public.site_settings set value = replace(value::text, 'صلات حقيقية بين المهنيين تتجاوز تبادل البطاقات إلى علاقات ذات أثر.', 'صلات حقيقية بين الأعضاء تتجاوز تبادل البطاقات إلى علاقات لها أثر.')::jsonb
 where position('صلات حقيقية بين المهنيين تتجاوز تبادل البطاقات إلى علاقات ذات أثر.' in value::text) > 0;
update public.site_settings set value = replace(value::text, '"برامج مبنية على احتياج"', '"برامج تبدأ من حاجة الأعضاء"')::jsonb
 where position('"برامج مبنية على احتياج"' in value::text) > 0;
update public.site_settings set value = replace(value::text, 'كل برنامج وفعالية نطلقها تنطلق من احتياجات يطرحها الأعضاء أنفسهم.', 'كل برنامج وفعالية يبدآن من حاجة يطرحها الأعضاء أنفسهم.')::jsonb
 where position('كل برنامج وفعالية نطلقها تنطلق من احتياجات يطرحها الأعضاء أنفسهم.' in value::text) > 0;
-- L20: the title above the three principles is "مبادئنا" (it said "ما يجعل مشبك مختلفًا", which the title of the four
-- reasons lower on the page says again). Only where the seeded title still stands.
update public.site_settings
   set value = jsonb_set(jsonb_set(jsonb_set(value, '{primaryColorTitle1,ar}', '"مبادئنا"'), '{secondaryColorTitle,ar}', '""'), '{primaryColorTitle2,ar}', '""')
 where key = 'PRINCIPLES_SECTION' and value #>> '{primaryColorTitle1,ar}' = 'ما يجعل' and value #>> '{secondaryColorTitle,ar}' = 'مشبك'
   and value #>> '{primaryColorTitle2,ar}' = 'مختلفًا';
