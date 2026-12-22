export const visitTypes = {
  InitialSurvey: 'Initial Survey',
  ReMeasurement: 'Re-measurement',
  FollowUpSurvey: 'Follow-up Survey',
}

export const surveyPackCategories = {
  SurveyRequirement: 'Survey Requirement Files',
  SurveyFormTemplate: 'Survey Form Templates',
  MallProvidedFile: 'Mall Provided Files',
}

export const visitResultsCategories = {
  SitePhoto: 'Site Photos',
  MeasurementSketch: 'Measurement Sketches',
  CompletedSurveyForm: 'Completed Survey Forms',
  Other: 'Other Result Files',
}

export function visitTypeLabel(value: string) {
  return visitTypes[value as keyof typeof visitTypes] ?? value
}

export function surveyPreviewUrl(id: string, edit = false) {
  return `/surveys/work-orders/preview?workOrderId=${encodeURIComponent(id)}${edit ? '&edit=1' : ''}`
}

export function surveyNumber(number: number) {
  return `SWO-${String(number).padStart(3, '0')}`
}
