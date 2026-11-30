export const ACADEMIC_YEARS=["First Year","Second Year","Third Year","Fourth Year"] as const;

const aliases:Record<string,(typeof ACADEMIC_YEARS)[number]>={
 "1":"First Year","1st":"First Year","first":"First Year","first year":"First Year","year 1":"First Year",
 "2":"Second Year","2nd":"Second Year","second":"Second Year","second year":"Second Year","year 2":"Second Year",
 "3":"Third Year","3rd":"Third Year","third":"Third Year","third year":"Third Year","year 3":"Third Year",
 "4":"Fourth Year","4th":"Fourth Year","fourth":"Fourth Year","fourth year":"Fourth Year","year 4":"Fourth Year"
};

export function normalizeAcademicYear(value:string|null|undefined):string{
 const cleaned=String(value??"").trim();
 return aliases[cleaned.toLowerCase()]??cleaned;
}

export function academicYearLabel(value:string|null|undefined,locale:"ko"|"en"|"my"){
 const normalized=normalizeAcademicYear(value);
 const index=ACADEMIC_YEARS.indexOf(normalized as (typeof ACADEMIC_YEARS)[number]);
 return locale==="ko"&&index>=0?`${index+1}학년`:normalized;
}
