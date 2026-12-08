export type ClinicAssessmentIndicator = {
  id: string;
  title: string;
  details: string;
  rating_labels: string[];
  sort_order: number;
};

export type ClinicAssessmentMaterial = {
  id: string;
  title: string;
  details: string;
  indicators: ClinicAssessmentIndicator[];
};

export type ClinicAssessmentTemplate = {
  editable: boolean;
  materials: ClinicAssessmentMaterial[];
};

export type ClinicAssessmentResult = {
  registration_id: string;
  indicator_id: string;
  material_title: string;
  indicator_title: string;
  level_index: number;
  level_label: string;
  note: string;
};
