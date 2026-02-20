import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';

const COLORS = {
  bg: '#0D0D0D',
  surface: '#1A1A1A',
  soft: '#556573',
  muted: '#BAC8D9',
  text: '#F2F2F2',
  primary: '#F26E50',
  accent: '#F24E29',
  line: '#2E2E2E',
  success: '#2BB673',
};

const STORAGE_KEYS = {
  profile: '@traingin/profile',
  planState: '@traingin/planState',
  trainingMeta: '@traingin/trainingMeta',
};

const BODY_TYPES = [
  'Normal',
  'Tynn',
  'Skinny fat',
  'Overvektig',
  'Undervektig',
  'Atletisk',
  'Annet',
];

const GOALS = ['Bulk', 'Lean', 'Holde vekt', 'Helse', 'Styrke', 'Utholdenhet'];

const TRAINING_SPLITS = [
  {
    id: 'upper-lower',
    label: 'Upper/Lower',
    description: 'Upper, Lower, Rest, Upper, Lower, Rest, Rest',
  },
  {
    id: 'ppl-cardio',
    label: 'Push/Leg/Pull/Cardio',
    description: 'Push, Leg, Pull, Cardio, Rest, Rest, Valgfri',
  },
  {
    id: 'fullbody',
    label: 'Full body',
    description: 'Full body, Rest, Full body, Rest, Full body, Rest, Rest',
  },
];

const WEEK_DAYS = [
  { id: 'mon', label: 'Mandag' },
  { id: 'tue', label: 'Tirsdag' },
  { id: 'wed', label: 'Onsdag' },
  { id: 'thu', label: 'Torsdag' },
  { id: 'fri', label: 'Fredag' },
  { id: 'sat', label: 'Lørdag' },
  { id: 'sun', label: 'Søndag' },
];

const WORKOUT_LIBRARY = {
  upper: {
    title: 'Upper',
    warmup: 'Oppvarming: 8-10 min lett cardio + dynamisk skuldermobilitet',
    exercises: ['Benkpress', 'Pullups', 'Skulderpress', 'Stangroing', 'Biceps curl', 'Triceps pushdown'],
  },
  lower: {
    title: 'Lower',
    warmup: 'Oppvarming: 8-10 min sykling + hofte/ankelmobilitet',
    exercises: ['Beinpress', 'Rumensk markløft', 'Leg press', 'Leg extension', 'Leg curl'],
  },
  push: {
    title: 'Push',
    warmup: 'Oppvarming: 8 min + skuldermobilitet',
    exercises: ['Benkpress', 'Skrå hantelpress', 'Skulderpress', 'Sidehev', 'Triceps pushdown'],
  },
  leg: {
    title: 'Leg',
    warmup: 'Oppvarming: 8-10 min + kne/hofte mobilitet',
    exercises: ['Knebøy', 'Leg press', 'Rumensk markløft', 'Leg extension', 'Leg curl'],
  },
  pull: {
    title: 'Pull',
    warmup: 'Oppvarming: 8 min + ryggaktivering',
    exercises: ['Pullups', 'Stangroing', 'Sittende roing', 'Face pulls', 'Biceps curl'],
  },
  cardio: {
    title: 'Cardio',
    warmup: 'Oppvarming: 5 min rolig gange',
    exercises: ['30-45 min rask gange, jogg eller sykkel'],
  },
  full: {
    title: 'Full body',
    warmup: 'Oppvarming: 8-10 min + mobilitet',
    exercises: ['Knebøy', 'Benkpress', 'Roing', 'Skulderpress', 'Leg curl', 'Planke'],
  },
  rest: {
    title: 'Rest Day',
    warmup: 'Lett mobilitet eller rolig gåtur',
    exercises: ['Ingen styrkeøkt planlagt i dag'],
  },
};

const DEFAULT_TARGET_REPS = [8, 8, 8];

function roundKg(value) {
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 10) / 10;
}

function getTemplateForSplit(splitId) {
  const splitTemplates = {
    'upper-lower': ['upper', 'lower', 'rest', 'upper', 'lower', 'rest', 'rest'],
    'ppl-cardio': ['push', 'leg', 'pull', 'cardio', 'rest', 'rest', 'full'],
    fullbody: ['full', 'rest', 'full', 'rest', 'full', 'rest', 'rest'],
  };

  const selected = splitTemplates[splitId] || splitTemplates['upper-lower'];
  return WEEK_DAYS.map((day, index) => ({
    ...day,
    type: selected[index],
    trainingDone: false,
    waterDone: false,
    foodDone: false,
    meals: [],
    completed: false,
    performance: [],
  }));
}

function toBoolean(value) {
  return value === true || value === 'true';
}

function normalizePlanState(storedPlan, splitId) {
  const template = getTemplateForSplit(splitId);
  if (!Array.isArray(storedPlan) || storedPlan.length === 0) {
    return template;
  }

  return template.map((day) => {
    const found = storedPlan.find((item) => item?.id === day.id);
    if (!found) {
      return day;
    }

    return {
      ...day,
      ...found,
      trainingDone: toBoolean(found.trainingDone),
      waterDone: toBoolean(found.waterDone),
      foodDone: toBoolean(found.foodDone),
      completed: toBoolean(found.completed),
      meals: Array.isArray(found.meals) ? found.meals : [],
      performance: Array.isArray(found.performance) ? found.performance : [],
    };
  });
}

function normalizeTrainingMeta(raw) {
  if (!raw || typeof raw !== 'object') {
    return { nextWeekNumber: 1, weekHistory: [], exerciseProgress: {} };
  }
  return {
    nextWeekNumber: Number(raw.nextWeekNumber) > 0 ? Number(raw.nextWeekNumber) : 1,
    weekHistory: Array.isArray(raw.weekHistory) ? raw.weekHistory : [],
    exerciseProgress: raw.exerciseProgress && typeof raw.exerciseProgress === 'object' ? raw.exerciseProgress : {},
  };
}

function parseRepInput(value) {
  return value
    .split(/[-,\s]+/)
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item) && item >= 0);
}

function formatReps(reps) {
  return reps.join('-');
}

function getProgressForExercise(exerciseProgress, exercise) {
  const saved = exerciseProgress[exercise];
  if (!saved) {
    return {
      targetReps: DEFAULT_TARGET_REPS,
      suggestedWeight: null,
      lastWeight: null,
      lastResult: '',
      lastNote: '',
    };
  }

  return {
    targetReps: Array.isArray(saved.targetReps) && saved.targetReps.length > 0 ? saved.targetReps : DEFAULT_TARGET_REPS,
    suggestedWeight: Number.isFinite(saved.suggestedWeight) ? saved.suggestedWeight : null,
    lastWeight: Number.isFinite(saved.lastWeight) ? saved.lastWeight : null,
    lastResult: typeof saved.lastResult === 'string' ? saved.lastResult : '',
    lastNote: typeof saved.lastNote === 'string' ? saved.lastNote : '',
  };
}

function evaluateProgress(targetReps, achievedReps, weightKg) {
  const target = targetReps.length > 0 ? targetReps : DEFAULT_TARGET_REPS;
  const achieved = target.map((_, index) => Number(achievedReps[index]) || 0);
  const success = target.every((goal, index) => achieved[index] >= goal);

  if (success) {
    return {
      nextTarget: [...DEFAULT_TARGET_REPS],
      nextWeight: Number.isFinite(weightKg) ? roundKg(weightKg + 2.5) : null,
      note: 'Sterkt. Neste gang foreslas +2.5 kg.',
    };
  }

  const firstFailIndex = target.findIndex((goal, index) => achieved[index] < goal);
  if (firstFailIndex >= 0 && achieved[firstFailIndex] === target[firstFailIndex] - 1) {
    const nextTarget = [...achieved];
    for (let i = 0; i < firstFailIndex; i += 1) {
      nextTarget[i] = target[i];
    }
    nextTarget[firstFailIndex] = target[firstFailIndex];
    return {
      nextTarget,
      nextWeight: Number.isFinite(weightKg) ? roundKg(weightKg) : null,
      note: `Nytt delmal: ${formatReps(nextTarget)} pa samme vekt.`,
    };
  }

  if (Number.isFinite(weightKg)) {
    const reduced = roundKg(Math.max(weightKg - 2.5, 0));
    return {
      nextTarget: [...target],
      nextWeight: reduced,
      note: `Hold repsmal ${formatReps(target)}. Vurder ${reduced} kg.`,
    };
  }

  return {
    nextTarget: [...target],
    nextWeight: null,
    note: `Hold repsmal ${formatReps(target)} til det sitter.`,
  };
}

function InputField({ label, value, onChangeText, placeholder, keyboardType = 'default' }) {
  return (
    <View style={styles.inputBlock}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.muted}
        keyboardType={keyboardType}
      />
    </View>
  );
}

function SelectCard({ label, selected, onPress, description, compact = false }) {
  return (
    <Pressable
      style={[styles.selectCard, compact ? styles.selectCardCompact : null, selected ? styles.selectCardActive : null]}
      onPress={onPress}
    >
      <Text style={styles.selectCardText}>{label}</Text>
      {description ? <Text style={styles.selectCardSubText}>{description}</Text> : null}
    </Pressable>
  );
}

function OnboardingScreen({ onComplete }) {
  const [step, setStep] = useState(0);

  const [name, setName] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [birthMonth, setBirthMonth] = useState('');
  const [birthDay, setBirthDay] = useState('');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');

  const [bodyType, setBodyType] = useState('');
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState('');
  const [goal, setGoal] = useState('');
  const [trainingSplit, setTrainingSplit] = useState('upper-lower');

  const canContinueStepOne = Boolean(
    name.trim() &&
      birthYear.trim().length === 4 &&
      birthMonth.trim() &&
      birthDay.trim() &&
      weight.trim() &&
      height.trim(),
  );

  const canFinish = Boolean(bodyType && workoutsPerWeek && goal && trainingSplit);

  const handleFinish = () => {
    if (!canFinish) {
      Alert.alert('Mangler informasjon', 'Fyll ut alle felt før du fortsetter.');
      return;
    }

    onComplete({
      name: name.trim(),
      birthDate: {
        year: birthYear.trim(),
        month: birthMonth.trim(),
        day: birthDay.trim(),
      },
      weight: weight.trim(),
      height: height.trim(),
      bodyType,
      workoutsPerWeek: workoutsPerWeek.trim(),
      goal,
      trainingSplit,
    });
  };

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Registrering</Text>
      <Text style={styles.subtitle}>Steg {step + 1} av 2</Text>

      {step === 0 ? (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <InputField label="Navn" value={name} onChangeText={setName} placeholder="Fornavn" />
          <View style={styles.row}>
            <View style={styles.rowItem}>
              <InputField
                label="Fødselsår"
                value={birthYear}
                onChangeText={setBirthYear}
                placeholder="2000"
                keyboardType="number-pad"
              />
            </View>
            <View style={styles.rowItem}>
              <InputField
                label="Måned"
                value={birthMonth}
                onChangeText={setBirthMonth}
                placeholder="08"
                keyboardType="number-pad"
              />
            </View>
            <View style={styles.rowItem}>
              <InputField
                label="Dag"
                value={birthDay}
                onChangeText={setBirthDay}
                placeholder="21"
                keyboardType="number-pad"
              />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.rowItem}>
              <InputField
                label="Vekt (kg)"
                value={weight}
                onChangeText={setWeight}
                placeholder="75"
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.rowItem}>
              <InputField
                label="Høyde (cm)"
                value={height}
                onChangeText={setHeight}
                placeholder="180"
                keyboardType="number-pad"
              />
            </View>
          </View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.sectionTitle}>Hvordan ser du deg selv kroppsmessig?</Text>
          <View style={styles.chipWrap}>
            {BODY_TYPES.map((item) => (
              <SelectCard key={item} label={item} compact selected={bodyType === item} onPress={() => setBodyType(item)} />
            ))}
          </View>

          <InputField
            label="Hvor mange økter per uke?"
            value={workoutsPerWeek}
            onChangeText={setWorkoutsPerWeek}
            placeholder="4"
            keyboardType="number-pad"
          />

          <Text style={styles.sectionTitle}>Hva ønsker du å oppnå?</Text>
          <View style={styles.chipWrap}>
            {GOALS.map((item) => (
              <SelectCard key={item} label={item} compact selected={goal === item} onPress={() => setGoal(item)} />
            ))}
          </View>

          <Text style={styles.sectionTitle}>Velg treningsplan</Text>
          <View style={styles.cardList}>
            {TRAINING_SPLITS.map((item) => (
              <SelectCard
                key={item.id}
                label={item.label}
                description={item.description}
                selected={trainingSplit === item.id}
                onPress={() => setTrainingSplit(item.id)}
              />
            ))}
          </View>
        </ScrollView>
      )}

      <View style={styles.footerButtons}>
        {step > 0 ? (
          <Pressable style={styles.secondaryButton} onPress={() => setStep(0)}>
            <Text style={styles.secondaryButtonText}>Tilbake</Text>
          </Pressable>
        ) : null}
        {step === 0 ? (
          <Pressable
            style={[styles.primaryButton, canContinueStepOne ? null : styles.buttonDisabled]}
            onPress={() => (canContinueStepOne ? setStep(1) : null)}
          >
            <Text style={styles.primaryButtonText}>Fortsett</Text>
          </Pressable>
        ) : (
          <Pressable style={[styles.primaryButton, canFinish ? null : styles.buttonDisabled]} onPress={handleFinish}>
            <Text style={styles.primaryButtonText}>Fullfør</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function Checkpoint({ label, checked, onToggle, disabled }) {
  return (
    <Pressable style={styles.checkpointRow} onPress={onToggle} disabled={disabled}>
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? COLORS.primary : COLORS.muted} />
      <Text style={[styles.checkpointText, disabled ? styles.disabledText : null]}>{label}</Text>
    </Pressable>
  );
}

function DayCheckpointIndicators({ day }) {
  const indicators = [
    { key: 'trainingDone', icon: 'barbell-outline' },
    { key: 'foodDone', icon: 'restaurant-outline' },
    { key: 'waterDone', icon: 'water-outline' },
  ];

  return (
    <View style={styles.dayIndicatorWrap}>
      {indicators.map((item) => {
        const active = Boolean(day[item.key]);
        return (
          <View key={item.key} style={[styles.dayIndicator, active ? styles.dayIndicatorActive : null]}>
            <Ionicons name={item.icon} size={11} color={active ? COLORS.bg : COLORS.muted} />
          </View>
        );
      })}
      <View style={[styles.dayIndicator, day.completed ? styles.dayIndicatorComplete : null]}>
        <Ionicons name={day.completed ? 'checkmark' : 'time-outline'} size={11} color={day.completed ? COLORS.bg : COLORS.muted} />
      </View>
    </View>
  );
}

function DayDetails({ day, onAddMeal }) {
  const [mealText, setMealText] = useState('');
  const workout = WORKOUT_LIBRARY[day.type] || WORKOUT_LIBRARY.rest;

  const saveMeal = () => {
    const value = mealText.trim();
    if (!value) {
      return;
    }
    onAddMeal(day.id, value);
    setMealText('');
  };

  return (
    <View style={styles.detailsCard}>
      <Text style={styles.sectionTitle}>{day.label}</Text>
      <Text style={styles.dayType}>{workout.title}</Text>

      <Text style={styles.subHeader}>Oppvarming</Text>
      <Text style={styles.bodyText}>{workout.warmup}</Text>

      <Text style={styles.subHeader}>Dagens økt</Text>
      {workout.exercises.map((exercise) => (
        <Text key={exercise} style={styles.bodyText}>
          • {exercise}
        </Text>
      ))}

      <Text style={styles.subHeader}>Mat i dag</Text>
      <View style={styles.mealInputRow}>
        <TextInput
          style={[styles.input, styles.mealInput]}
          placeholder="Legg inn mat du har spist"
          placeholderTextColor={COLORS.muted}
          value={mealText}
          onChangeText={setMealText}
        />
        <Pressable style={styles.smallButton} onPress={saveMeal}>
          <Text style={styles.smallButtonText}>Legg til</Text>
        </Pressable>
      </View>
      {day.meals.length === 0 ? (
        <Text style={styles.bodyText}>Ingen mat registrert enda.</Text>
      ) : (
        day.meals.map((meal, index) => (
          <Text key={`${meal}-${index}`} style={styles.bodyText}>
            • {meal}
          </Text>
        ))
      )}
    </View>
  );
}

function PlanScreen({
  profile,
  planState,
  setPlanState,
  exerciseProgress,
  onCompleteDay,
  weekNumber,
}) {
  const [selectedDayId, setSelectedDayId] = useState('mon');
  const [showSessionForm, setShowSessionForm] = useState(false);
  const [exercise, setExercise] = useState('');
  const [setCount, setSetCount] = useState(3);
  const [repInput, setRepInput] = useState('8-8-8');
  const [weightInput, setWeightInput] = useState('');

  const focusDay = useMemo(() => planState.find((day) => !day.completed) || planState[0], [planState]);
  const selectedDay = useMemo(
    () => planState.find((item) => item.id === selectedDayId) || focusDay,
    [planState, selectedDayId, focusDay],
  );

  useEffect(() => {
    if (!selectedDay || selectedDay.completed) {
      setSelectedDayId(focusDay?.id || 'mon');
    }
  }, [selectedDay, focusDay]);

  useEffect(() => {
    if (!selectedDay) {
      return;
    }
    const workout = WORKOUT_LIBRARY[selectedDay.type] || WORKOUT_LIBRARY.rest;
    setExercise(workout.exercises[0] || '');
  }, [selectedDay?.id]);

  useEffect(() => {
    if (!exercise) {
      return;
    }
    const progress = getProgressForExercise(exerciseProgress, exercise);
    const target = progress.targetReps || DEFAULT_TARGET_REPS;
    setSetCount(target.length);
    setRepInput(formatReps(target));
    if (Number.isFinite(progress.suggestedWeight)) {
      setWeightInput(String(progress.suggestedWeight));
    } else if (Number.isFinite(progress.lastWeight)) {
      setWeightInput(String(progress.lastWeight));
    } else {
      setWeightInput('');
    }
  }, [exercise, exerciseProgress]);

  const updateDay = (dayId, updater) => {
    setPlanState((prev) => prev.map((day) => (day.id === dayId ? updater(day) : day)));
  };

  const allChecked = Boolean(selectedDay?.trainingDone && selectedDay?.waterDone && selectedDay?.foodDone);
  const isRestDay = selectedDay?.type === 'rest';

  const handleSessionDone = () => {
    if (!selectedDay || !exercise) {
      Alert.alert('Mangler data', 'Velg en øvelse.');
      return;
    }

    const reps = parseRepInput(repInput).slice(0, setCount);
    if (reps.length !== setCount) {
      Alert.alert('Mangler reps', `Legg inn ${setCount} sett med reps, for eksempel 8-8-8.`);
      return;
    }

    const weight = Number(weightInput.replace(',', '.'));
    onCompleteDay(selectedDay.id, {
      dayLabel: selectedDay.label,
      exercise,
      sets: setCount,
      reps,
      weightKg: Number.isFinite(weight) ? roundKg(weight) : null,
    });
    setShowSessionForm(false);
  };

  const workout = WORKOUT_LIBRARY[selectedDay?.type] || WORKOUT_LIBRARY.rest;
  const progressForExercise = !isRestDay && exercise ? getProgressForExercise(exerciseProgress, exercise) : null;
  const repTarget = progressForExercise ? formatReps(progressForExercise.targetReps) : formatReps(DEFAULT_TARGET_REPS);

  return (
    <ScrollView style={styles.contentScreen} contentContainerStyle={styles.scrollContent}>
      <Text style={styles.title}>Plan</Text>
      <Text style={styles.subtitle}>
        {profile.name} • Mål: {profile.goal} • Week {weekNumber}
      </Text>

      <Text style={styles.sectionTitle}>Ukeoversikt</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.daysRow}>
        {planState.map((item) => {
          const dayWorkout = WORKOUT_LIBRARY[item.type] || WORKOUT_LIBRARY.rest;
          return (
            <Pressable
              key={item.id}
              style={[
                styles.dayCard,
                selectedDay?.id === item.id ? styles.dayCardActive : null,
                item.completed ? styles.dayCardCompleted : null,
              ]}
              onPress={() => setSelectedDayId(item.id)}
            >
              <View style={styles.dayCardHeader}>
                <View>
                  <Text style={styles.dayCardLabel}>{item.label}</Text>
                  <Text style={styles.dayCardType}>{dayWorkout.title}</Text>
                </View>
                <DayCheckpointIndicators day={item} />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {selectedDay ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Dagens Checkpoint</Text>
          <Checkpoint
            label="Trening"
            checked={Boolean(selectedDay.trainingDone)}
            disabled={selectedDay.completed}
            onToggle={() =>
              updateDay(selectedDay.id, (day) => ({
                ...day,
                trainingDone: !Boolean(day.trainingDone),
              }))
            }
          />
          <Checkpoint
            label="Vann"
            checked={Boolean(selectedDay.waterDone)}
            disabled={selectedDay.completed}
            onToggle={() =>
              updateDay(selectedDay.id, (day) => ({
                ...day,
                waterDone: !Boolean(day.waterDone),
              }))
            }
          />
          <Checkpoint
            label="Mat"
            checked={Boolean(selectedDay.foodDone)}
            disabled={selectedDay.completed}
            onToggle={() =>
              updateDay(selectedDay.id, (day) => ({
                ...day,
                foodDone: !Boolean(day.foodDone),
              }))
            }
          />

          {allChecked && !selectedDay.completed && !showSessionForm ? (
            <View style={styles.confirmCard}>
              <Text style={styles.sectionTitle}>Har du fullført {selectedDay.label}?</Text>
              <View style={styles.confirmButtons}>
                <Pressable
                  style={styles.secondaryButton}
                  onPress={() =>
                    updateDay(selectedDay.id, (day) => ({
                      ...day,
                      trainingDone: false,
                      waterDone: false,
                      foodDone: false,
                    }))
                  }
                >
                  <Text style={styles.secondaryButtonText}>Nei</Text>
                </Pressable>
                <Pressable
                  style={styles.primaryButton}
                  onPress={() => {
                    if (isRestDay) {
                      onCompleteDay(selectedDay.id, null);
                      return;
                    }
                    setShowSessionForm(true);
                  }}
                >
                  <Text style={styles.primaryButtonText}>Ja</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {isRestDay && !selectedDay.completed ? (
            <Text style={styles.bodyText}>Rest day: ingen vektforslag i dag.</Text>
          ) : null}

          {showSessionForm && !selectedDay.completed && !isRestDay ? (
            <View style={styles.sessionCard}>
              <Text style={styles.sectionTitle}>Logg økta</Text>
              <Text style={styles.bodyText}>Mål nå: {repTarget}</Text>
              {progressForExercise?.lastNote ? <Text style={styles.bodyText}>{progressForExercise.lastNote}</Text> : null}

              <Text style={styles.inputLabel}>Øvelse</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.exerciseRow}>
                {workout.exercises.map((item) => (
                  <SelectCard
                    key={item}
                    label={item}
                    compact
                    selected={exercise === item}
                    onPress={() => setExercise(item)}
                  />
                ))}
              </ScrollView>

              <Text style={styles.inputLabel}>Sett</Text>
              <View style={styles.chipWrap}>
                {[1, 2, 3, 4, 5, 6].map((count) => (
                  <SelectCard
                    key={String(count)}
                    label={`${count}`}
                    compact
                    selected={setCount === count}
                    onPress={() => setSetCount(count)}
                  />
                ))}
              </View>

              <InputField
                label="Reps per sett"
                value={repInput}
                onChangeText={setRepInput}
                placeholder="8-8-8"
                keyboardType="number-pad"
              />
              <InputField
                label="Kg"
                value={weightInput}
                onChangeText={setWeightInput}
                placeholder="20"
                keyboardType="decimal-pad"
              />

              <Pressable style={styles.primaryButton} onPress={handleSessionDone}>
                <Text style={styles.primaryButtonText}>Ferdig</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {selectedDay ? (
        <DayDetails
          day={selectedDay}
          onAddMeal={(dayId, meal) =>
            updateDay(dayId, (day) => ({
              ...day,
              meals: [...day.meals, meal],
              foodDone: true,
            }))
          }
        />
      ) : null}
    </ScrollView>
  );
}

function HomeScreen() {
  return (
    <View style={styles.centerScreen}>
      <Text style={styles.title}>Home</Text>
      <Text style={styles.subtitle}>Venner og videoer kan legges inn senere.</Text>
    </View>
  );
}

function ProfileScreen({ profile, onReset, trainingMeta }) {
  return (
    <ScrollView style={styles.contentScreen} contentContainerStyle={styles.scrollContent}>
      <Text style={styles.title}>Meg</Text>
      <Text style={styles.subtitle}>{profile?.name || 'Bruker'}</Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Historikk</Text>
        {trainingMeta.weekHistory.length === 0 ? (
          <Text style={styles.bodyText}>Ingen fullførte uker enda.</Text>
        ) : (
          trainingMeta.weekHistory.map((week) => {
            const logs = week.days.flatMap((day) => day.performance || []);
            return (
              <View key={week.id} style={styles.weekHistoryCard}>
                <Text style={styles.weekHistoryTitle}>{week.label}</Text>
                <Text style={styles.bodyText}>Logger: {logs.length}</Text>
                {logs.slice(0, 2).map((entry, index) => (
                  <Text key={`${week.id}-${index}`} style={styles.bodyText}>
                    • {entry.exercise}: {entry.reps.join('-')} @ {entry.weightKg ?? '-'} kg
                  </Text>
                ))}
              </View>
            );
          })
        )}
      </View>

      <Pressable style={styles.secondaryButton} onPress={onReset}>
        <Text style={styles.secondaryButtonText}>Nullstill registrering</Text>
      </Pressable>
    </ScrollView>
  );
}

function TabBar({ activeTab, onChange }) {
  const tabs = [
    { key: 'profile', label: 'Meg', icon: 'person-outline' },
    { key: 'plan', label: 'Plan', icon: 'calendar-outline' },
    { key: 'home', label: 'Home', icon: 'home-outline' },
  ];

  return (
    <View style={styles.tabBar}>
      {tabs.map((tab) => {
        const active = activeTab === tab.key;
        return (
          <Pressable key={tab.key} style={styles.tabButton} onPress={() => onChange(tab.key)}>
            <Ionicons name={tab.icon} size={22} color={active ? COLORS.primary : COLORS.muted} />
            <Text style={[styles.tabLabel, active ? styles.tabLabelActive : null]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function MainApp({
  profile,
  planState,
  setPlanState,
  onReset,
  exerciseProgress,
  onCompleteDay,
  weekNumber,
  trainingMeta,
}) {
  const [tab, setTab] = useState('plan');

  return (
    <View style={styles.mainWrap}>
      <View style={styles.mainContent}>
        {tab === 'profile' ? <ProfileScreen profile={profile} onReset={onReset} trainingMeta={trainingMeta} /> : null}
        {tab === 'plan' ? (
          <PlanScreen
            profile={profile}
            planState={planState}
            setPlanState={setPlanState}
            exerciseProgress={exerciseProgress}
            onCompleteDay={onCompleteDay}
            weekNumber={weekNumber}
          />
        ) : null}
        {tab === 'home' ? <HomeScreen /> : null}
      </View>
      <TabBar activeTab={tab} onChange={setTab} />
    </View>
  );
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [planState, setPlanState] = useState([]);
  const [trainingMeta, setTrainingMeta] = useState({
    nextWeekNumber: 1,
    weekHistory: [],
    exerciseProgress: {},
  });

  const transition = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loadData = async () => {
      try {
        const profileRaw = await AsyncStorage.getItem(STORAGE_KEYS.profile);
        const storedProfile = profileRaw ? JSON.parse(profileRaw) : null;

        if (storedProfile) {
          setProfile(storedProfile);
          const planRaw = await AsyncStorage.getItem(STORAGE_KEYS.planState);
          const storedPlan = planRaw ? JSON.parse(planRaw) : null;
          setPlanState(normalizePlanState(storedPlan, storedProfile.trainingSplit));
        }

        const metaRaw = await AsyncStorage.getItem(STORAGE_KEYS.trainingMeta);
        const storedMeta = metaRaw ? JSON.parse(metaRaw) : null;
        setTrainingMeta(normalizeTrainingMeta(storedMeta));
      } catch (error) {
        console.log('Kunne ikke laste data', error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  useEffect(() => {
    if (!profile) {
      return;
    }
    AsyncStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile)).catch(() => {
      console.log('Kunne ikke lagre profil');
    });
  }, [profile]);

  useEffect(() => {
    if (!profile || planState.length === 0) {
      return;
    }
    AsyncStorage.setItem(STORAGE_KEYS.planState, JSON.stringify(planState)).catch(() => {
      console.log('Kunne ikke lagre plan');
    });
  }, [planState, profile]);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.trainingMeta, JSON.stringify(trainingMeta)).catch(() => {
      console.log('Kunne ikke lagre treningsmetadata');
    });
  }, [trainingMeta]);

  const animateSwap = (next) => {
    Animated.sequence([
      Animated.timing(transition, { toValue: 0, duration: 130, useNativeDriver: true }),
      Animated.timing(transition, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start(next);
  };

  const handleOnboardingComplete = (userData) => {
    animateSwap(() => {
      setProfile(userData);
      setPlanState(getTemplateForSplit(userData.trainingSplit));
    });
  };

  const handleCompleteDay = (dayId, payload) => {
    const hasSession = Boolean(payload && payload.exercise);
    const existingProgress = hasSession ? getProgressForExercise(trainingMeta.exerciseProgress, payload.exercise) : null;
    const evaluation = hasSession
      ? evaluateProgress(existingProgress.targetReps, payload.reps, payload.weightKg)
      : { note: 'Rest day registrert.' };
    const completedAt = new Date().toISOString();
    const weekLabel = `Week ${trainingMeta.nextWeekNumber}`;

    if (hasSession) {
      setTrainingMeta((prev) => ({
        ...prev,
        exerciseProgress: {
          ...prev.exerciseProgress,
          [payload.exercise]: {
            targetReps: evaluation.nextTarget,
            suggestedWeight: evaluation.nextWeight,
            lastWeight: payload.weightKg,
            lastResult: payload.reps.join('-'),
            lastNote: evaluation.note,
            lastLoggedAt: completedAt,
          },
        },
      }));
    }

    let completedWeekSnapshot = null;
    setPlanState((prev) => {
      const updated = prev.map((day) =>
        day.id === dayId
          ? {
              ...day,
              trainingDone: true,
              waterDone: true,
              foodDone: true,
              completed: true,
              performance: [
                ...(Array.isArray(day.performance) ? day.performance : []),
                ...(hasSession ? [{ ...payload, note: evaluation.note, completedAt }] : []),
              ],
            }
          : day,
      );

      if (updated.every((day) => day.completed)) {
        completedWeekSnapshot = updated;
        return getTemplateForSplit(profile.trainingSplit);
      }

      return updated;
    });

    if (completedWeekSnapshot) {
      setTrainingMeta((prev) => ({
        ...prev,
        weekHistory: [
          {
            id: `week-${prev.nextWeekNumber}`,
            label: `Week ${prev.nextWeekNumber}`,
            completedAt,
            days: completedWeekSnapshot,
          },
          ...prev.weekHistory,
        ],
        nextWeekNumber: prev.nextWeekNumber + 1,
      }));
      Alert.alert('Uke fullført', `${weekLabel} er lagret under Meg.`);
      return;
    }

    Alert.alert('Dag fullført', evaluation.note);
  };

  const handleReset = async () => {
    await AsyncStorage.multiRemove([STORAGE_KEYS.profile, STORAGE_KEYS.planState, STORAGE_KEYS.trainingMeta]);
    animateSwap(() => {
      setProfile(null);
      setPlanState([]);
      setTrainingMeta({
        nextWeekNumber: 1,
        weekHistory: [],
        exerciseProgress: {},
      });
    });
  };

  if (loading) {
    return (
      <View style={styles.centerScreen}>
        <StatusBar style="light" />
        <Text style={styles.subtitle}>Laster...</Text>
      </View>
    );
  }

  return (
    <View style={styles.appRoot}>
      <StatusBar style="light" />
      <Animated.View style={{ flex: 1, opacity: transition, transform: [{ translateX: transition.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
        {!profile ? (
          <OnboardingScreen onComplete={handleOnboardingComplete} />
        ) : (
          <MainApp
            profile={profile}
            planState={planState}
            setPlanState={setPlanState}
            onReset={handleReset}
            exerciseProgress={trainingMeta.exerciseProgress}
            onCompleteDay={handleCompleteDay}
            weekNumber={trainingMeta.nextWeekNumber}
            trainingMeta={trainingMeta}
          />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  appRoot: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  mainWrap: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  mainContent: {
    flex: 1,
  },
  tabBar: {
    height: 68,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingBottom: 10,
    paddingTop: 8,
  },
  tabButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 74,
  },
  tabLabel: {
    marginTop: 2,
    color: COLORS.muted,
    fontSize: 12,
  },
  tabLabelActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 18,
    paddingTop: 54,
  },
  contentScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 18,
    paddingTop: 54,
  },
  centerScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  scrollContent: {
    paddingBottom: 30,
  },
  title: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '700',
  },
  subtitle: {
    color: COLORS.muted,
    marginTop: 6,
    marginBottom: 16,
    fontSize: 14,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 10,
  },
  subHeader: {
    color: COLORS.text,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 6,
    fontSize: 15,
  },
  bodyText: {
    color: COLORS.muted,
    fontSize: 14,
    marginBottom: 4,
  },
  inputBlock: {
    marginBottom: 12,
  },
  inputLabel: {
    color: COLORS.muted,
    marginBottom: 6,
    fontSize: 13,
  },
  input: {
    backgroundColor: COLORS.surface,
    color: COLORS.text,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  rowItem: {
    flex: 1,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  cardList: {
    gap: 8,
    marginBottom: 14,
  },
  selectCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 10,
    padding: 12,
  },
  selectCardCompact: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  selectCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#2A1F1B',
  },
  selectCardText: {
    color: COLORS.text,
    fontWeight: '600',
  },
  selectCardSubText: {
    color: COLORS.muted,
    marginTop: 4,
    fontSize: 12,
  },
  footerButtons: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 24,
  },
  primaryButton: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: COLORS.bg,
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: COLORS.soft,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  secondaryButtonText: {
    color: COLORS.text,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  confirmCard: {
    marginTop: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 10,
  },
  confirmButtons: {
    marginTop: 8,
    flexDirection: 'row',
    gap: 10,
  },
  sessionCard: {
    marginTop: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 10,
  },
  exerciseRow: {
    marginBottom: 6,
  },
  disabledText: {
    opacity: 0.6,
  },
  checkpointRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 6,
    gap: 10,
  },
  checkpointText: {
    color: COLORS.text,
    fontSize: 15,
  },
  daysRow: {
    marginBottom: 8,
  },
  dayCard: {
    width: 130,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 12,
    padding: 12,
    marginRight: 8,
  },
  dayCardActive: {
    borderColor: COLORS.primary,
  },
  dayCardCompleted: {
    borderColor: COLORS.success,
    backgroundColor: '#15392B',
  },
  dayCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayCardLabel: {
    color: COLORS.text,
    fontWeight: '600',
    marginBottom: 4,
  },
  dayCardType: {
    color: COLORS.muted,
    fontSize: 12,
  },
  dayIndicatorWrap: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  dayIndicator: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayIndicatorActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary,
  },
  dayIndicatorComplete: {
    borderColor: COLORS.success,
    backgroundColor: COLORS.success,
  },
  detailsCard: {
    marginTop: 14,
    marginBottom: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 12,
    padding: 12,
  },
  dayType: {
    color: COLORS.accent,
    fontWeight: '700',
    marginTop: 2,
    marginBottom: 10,
  },
  mealInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  mealInput: {
    flex: 1,
  },
  smallButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  smallButtonText: {
    color: COLORS.bg,
    fontWeight: '800',
  },
  weekHistoryCard: {
    marginTop: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 10,
    padding: 10,
  },
  weekHistoryTitle: {
    color: COLORS.text,
    fontWeight: '700',
    marginBottom: 6,
  },
});
