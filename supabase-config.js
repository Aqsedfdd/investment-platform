/**
 * إعدادات Supabase — مزامنة بيانات العملاء بين جميع الأجهزة والدول.
 *
 * الصق القيم من لوحة Supabase: Project Settings → API
 *   url            = Project URL      (مثال: https://xxxxxxxx.supabase.co)
 *   publishableKey = anon / publishable key
 *
 * هاتان القيمتان عامّتان بطبيعتهما (تُحمَّل في المتصفح)، والحماية الفعلية
 * تأتي من سياسات RLS الموجودة في ملف supabase/setup.sql.
 * اتركهما فارغتين ليبقى التطبيق يعمل محليًا فقط بدون مزامنة.
 */
window.VOLTEX_SUPABASE_CONFIG = {
    url: "",
    publishableKey: ""
};
