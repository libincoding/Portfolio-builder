import Select from '../Select.jsx';

const OPTIONS = [
  { value: '', label: 'Select profession…', disabled: true },
  { value: 'developer-mern', label: 'Developer (MERN)' },
  { value: 'designer', label: 'Designer' },
  { value: 'student-fresher', label: 'Student/Fresher' },
  { value: 'freelancer', label: 'Freelancer' },
];

export default function ProfessionSelect({ value, onChange, disabled }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ fontWeight: 700 }}>Profession</div>
      <Select options={OPTIONS} value={value} onChange={onChange} disabled={disabled} fullWidth />
    </div>
  );
}

