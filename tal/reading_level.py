def adapt_reading_level(analysis, hero):
    recommendations = []

    grade = hero["grade"]

    average_length = analysis["average_words_per_sentence"]
    long_words = analysis["long_words"]

    if grade == "CP":
        if average_length > 6:
            recommendations.append(
                "Raccourcir les phrases."
            )
        if len(long_words) > 3:
            recommendations.append(
                "Simplifier le vocabulaire."
            )

    elif grade == "CE1":
        if average_length > 10:
            recommendations.append(
                "Privilégier des phrases plus courtes."
            )
        if len(long_words) > 5:
            recommendations.append(
                "Réduire le nombre de mots longs."
            )

    elif grade == "CM1":
        if len(long_words) > 8:
            recommendations.append(
                "Vérifier que les mots longs restent compréhensibles."
            )

    if not recommendations:
        recommendations.append(
            "Le texte semble adapté selon les critères définis."
        )

    return recommendations
