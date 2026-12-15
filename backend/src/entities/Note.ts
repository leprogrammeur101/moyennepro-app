import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, Unique } from "typeorm";
import { Devoir } from "./Devoir";
import { Eleve } from "./Eleve";

@Entity("notes")
@Unique(["devoir", "eleve"]) // une seule note par élève et par devoir
export class Note {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => Devoir, (devoir) => devoir.notes, { onDelete: "CASCADE" })
  devoir!: Devoir;

  @ManyToOne(() => Eleve, (eleve) => eleve.notes, { onDelete: "CASCADE" })
  eleve!: Eleve;

  // Si absent = true, valeur est forcée à 0 mais le coefficient du devoir
  // reste inclus dans le calcul de la moyenne (règle validée avec Soro).
  @Column({ type: "decimal", precision: 4, scale: 2 })
  valeur!: number;

  @Column({ default: false })
  absent!: boolean;

  // Bonus (+) ou malus (−) en points appliqué à cette note précise. La note
  // brute (`valeur`) n'est jamais modifiée ; la note retenue pour la moyenne
  // est valeur + ajustement, bornée entre 0 et le barème du devoir.
  @Column({ type: "decimal", precision: 4, scale: 2, default: 0 })
  ajustement!: number;

  @Column({ type: "varchar", length: 200, nullable: true })
  motif!: string | null;

  // Note écartée du calcul de la moyenne pour cet élève (choix de l'enseignant).
  @Column({ default: false })
  ecartee!: boolean;
}
