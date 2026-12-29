// Arabic for the fixed check messages. Summaries keep the English text.
const fixed={
 'Recorded route differs from expected route.':'المسار المسجّل يختلف عن المسار المتوقع.',
 'Recorded state differs from expected state.':'الحالة المسجّلة تختلف عن الحالة المتوقعة.',
 'A test that did not run cannot have an observed result.':'اختبار لم يُشغَّل لا يمكن أن تكون له نتيجة ملاحظة.',
 'A skipped fixture cannot contain a test note.':'الحالة المتخطّاة لا يمكن أن تحتوي ملاحظة اختبار.',
 'A plan cannot claim an observed result.':'الخطة لا يمكنها ادّعاء نتيجة ملاحظة.',
 'A test note needs a valid state and matching evidence.':'ملاحظة الاختبار تحتاج حالة صالحة ودليلاً مطابقاً لها.',
 'Ask one question without claiming a result.':'اطرح سؤالاً واحداً دون ادّعاء نتيجة.',
 'A skipped fixture cannot contain an output.':'الحالة المتخطّاة لا يمكن أن تحتوي مخرجات.',
};
export function arabic(message){
 if(Object.hasOwn(fixed,message))return fixed[message];
 const missing=/^Missing (behavior|expectedResult|observedResult|setup|action)\.$/.exec(message);
 return missing?`الحقل ${missing[1]} مفقود.`:null;
}
export const messageHtml=(message,escape)=>{const ar=arabic(message);return `<li>${escape(message)}${ar?`<span class="ar" lang="ar" dir="rtl">${escape(ar)}</span>`:''}</li>`;};
