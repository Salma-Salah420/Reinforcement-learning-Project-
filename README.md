# حكاوي الميدان

محاكاة لميدان الجلاء في الدقي. عمو جلال داخل من شارع التحرير ورايح للكوبري، وسيتو سميحة جاية من الاتجاه التاني. كل مشهد فيه ٨٠ عربية. تقدر تتابع العربيات من فوق، من الرصيف أو من جوه عربية أي شخصية.

![الميدان أثناء التشغيل](reports/figures/simulation/07-illustrated.png)

## التشغيل

نزّل الريبو وافتح `index.html` في Chrome أو Edge واضغط **عرض الميدان**. الملف فيه الصور والصوت وبيشتغل محليًا. اختار حركة متنوّعة أو زحمة الكوبري أو حركة النيل والنفق. اضغط على عربية عشان تشوف مشوارها.

## ملفات الفريق

| المكان | المحتوى | المسؤول في الخطة |
| --- | --- | --- |
| `src/story/` و`src/app.js` و`assets/` | الواجهة العربية والصور الأصلية وصوت الراديو | الشخص الأول |
| `data/raw/` و`tools/*network.py` و`data/final/network/` | المصادر وخطوط الحارات والمخارج وربطها بالرسمة | الشخص الثاني |
| `src/engine.js` و`src/plate.js` و`data/final/scenarios/` | ساعة المحاكاة وحركة العربيات والسيناريوهات | الشخص الثالث |
| `research/` و`reports/runs/` | نسخة التجارب المحفوظة والتدريب والمقارنة | الشخص الرابع |
| `tests/` و`reports/` | التحقق من الرحلات والكاميرات وتوثيق النتائج | الشخص الخامس |

[خطة الفريق وتفاصيل التسليم](docs/team-plan.pdf) · [دليل الصور](assets/README.md) · [تعريف حقول البيانات](data/final/data_dictionary.csv) · [تقرير الاختبارات](reports/validation_report.md)

## إعادة بناء المشروع

باستخدام Node.js وPython، شغّل من جذر الريبو:

```sh
node tools/build.cjs
python tools/build_story.py
```

الأمر الأول بيبني شاشة المرور في `dist/simulation.html`. التاني بيضمها مع الواجهة والصوت في `index.html`. بعد تعديل بيانات الخريطة، أعد تصدير الحارات قبل الخطوتين دول:

```sh
python -m pip install -r requirements.txt
python tools/compile_network.py
python tools/plate_network.py
```

## شبكة SUMO

الشبكة `data/final/network/galaa.net.xml` اتبنت بـ SUMO 1.28.0 (netconvert 1.28.0) من ملف الـ OSM بس، على الشكل المعتمد في `docs/network_decisions.md`. فيها 3 وحدات تحكم في الإشارات (A وB وC)، ولكل وحدة وكيل RL. A للتحرير وإشارة على الصينية قبل مدخله، وB للكوبري وشارل ديجول، وC للكورنيش. ملفات الوكلاء والبيئة: `signals.yaml` و`heroes.rou.xml` و`map_anchors.csv` في نفس الفولدر. لإعادة بنائها والتأكد من الشروط (محتاج SUMO 1.28.0 و`SUMO_HOME`):

```sh
sh data/final/network/run_all.sh
```

نتيجة التحقق بتتكتب في `data/final/network/verify_report.md`. أدوات الواجهة القديمة (`tools/galaa_network.py` و`tools/compile_network.py` و`tools/plate_network.py`) لسه ماشية على التصميم القديم، والمرجع دلوقتي هو `data/final/network`. الافتراضات متسجلة في `reports/source_evaluation.md` و`reports/cleaning_changelog.csv`. لو عايز تشوف الشبكة بعربيات بتتحرك في SUMO-GUI: `tools/watch/watch.bat` (الشرح في `tools/watch/watch_README.txt`، وفيه فيديو وصور في `tools/watch/media` و`tools/watch/screenshots`).

لتشغيل اختبارات المتصفح بعد البناء:

```sh
npm install
npx playwright install chromium
npm test
```

تقدر تحدد Chrome المثبّت عندك بمتغير `CHROME_PATH`. ملفات الاختبار المحلية بتطلع في `test-output/`.

## حدود النموذج

المباني بتتبع حدود الخريطة بقدر البيانات المتاحة. تفاصيل الواجهات غير الموثقة وأزمنة الإشارات تقديرية. توزيع العربيات مصطنع. العرض التفاعلي الحالي بيستخدم متحكم توقيت ثابت. التجربة المحفوظة في `research/run.cjs` تقارن ثلاث سياسات على نفس الطلب لكل بذرة، ونتائجها تخص بيئة التجربة الأساسية. ربط SUMO بالمشهد مرحلة لاحقة.
