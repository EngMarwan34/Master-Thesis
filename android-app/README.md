# تطبيق المحتسب (أندرويد)
غلاف Capacitor يفتح https://almohtaseb-portal.netlify.app (أي تحديث للموقع يصل للتطبيق تلقائياً بدون APK جديد).
البناء: `npx cap sync android && cd android && ./gradlew assembleRelease` ثم zipalign + apksigner بمفتاح التوقيع (غير موجود في المستودع — احفظه).
